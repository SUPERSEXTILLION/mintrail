from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.orm import Session

from app.models.tables import Account, PortfolioValuation, Transaction, User
from app.schemas.accounts import LIABILITY_KINDS, AccountCreate, AccountUpdate, ValuationCreate
from app.services.audit import record_audit
from app.services.fx import convert_minor, get_usd_rates


def _compute_derived_balance(kind: str, metadata: dict, explicit_balance: int | None) -> int:
    if explicit_balance is not None:
        return explicit_balance
    if kind == "gold":
        grams = metadata.get("weight_grams")
        rate = metadata.get("manual_rate_per_gram_minor")
        if grams is not None and rate is not None:
            val = (Decimal(str(grams)) * Decimal(str(rate))).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
            return int(val)
    if kind == "crypto":
        qty = metadata.get("quantity")
        unit_price = metadata.get("unit_price_minor")
        if qty is not None and unit_price is not None:
            val = (Decimal(str(qty)) * Decimal(str(unit_price))).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
            return int(val)
    if kind == "fd" and metadata.get("principal_minor") is not None:
        return int(metadata["principal_minor"])
    if (
        kind in {"loan", "mortgage", "auto_loan", "other_liability"}
        and metadata.get("outstanding_minor") is not None
    ):
        return int(metadata["outstanding_minor"])
    if kind in {"property", "vehicle"} and metadata.get("market_value_minor") is not None:
        return int(metadata["market_value_minor"])
    if kind in {"stock", "mutual_fund", "epf"} and metadata.get("current_value_minor") is not None:
        return int(metadata["current_value_minor"])
    return 0


def serialize_account(
    acct: Account,
    *,
    pending_links: int = 0,
    converted_balance_minor: int | None = None,
    base_currency: str | None = None,
) -> dict:
    return {
        "id": acct.id,
        "name": acct.name,
        "kind": acct.kind,
        "institution": acct.institution,
        "account_mask": acct.account_mask,
        "currency": acct.currency,
        "is_liability": acct.is_liability,
        "current_balance_minor": acct.current_balance_minor,
        "converted_balance_minor": (
            converted_balance_minor if converted_balance_minor is not None else acct.current_balance_minor
        ),
        "base_currency": base_currency or acct.currency,
        "balance_as_of": acct.balance_as_of.isoformat() if acct.balance_as_of else None,
        "metadata": acct.metadata_json or {},
        "is_archived": acct.is_archived,
        "pending_links": pending_links,
    }


def list_accounts_with_summary(
    db: Session,
    *,
    user_id: int,
    include_archived: bool = False,
    base_currency: str | None = None,
) -> dict:
    user = db.get(User, user_id)
    base_cur = (base_currency or (user.default_currency if user else "INR") or "INR").strip().upper()
    usd_rates, _ = get_usd_rates(db)

    q = db.query(Account).filter(Account.user_id == user_id)
    if not include_archived:
        q = q.filter(Account.is_archived.is_(False))
    accounts = q.order_by(Account.kind, Account.name).all()

    pending_counts: dict[int, int] = {}
    pending_rows = (
        db.query(Transaction.suggested_asset_account_id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.suggested_asset_account_id.isnot(None),
            Transaction.linked_asset_account_id.is_(None),
        )
        .all()
    )
    for (aid,) in pending_rows:
        if aid is not None:
            pending_counts[aid] = pending_counts.get(aid, 0) + 1

    total_assets = 0
    total_liabilities = 0
    by_group = {
        "liquid_minor": 0,
        "fixed_income_minor": 0,
        "market_minor": 0,
        "crypto_minor": 0,
        "property_vehicle_minor": 0,
        "offline_retirement_minor": 0,
        "liabilities_minor": 0,
    }
    items = []
    for acct in accounts:
        bal = convert_minor(acct.current_balance_minor, acct.currency, base_cur, usd_rates)
        if acct.is_liability:
            total_liabilities += bal
            by_group["liabilities_minor"] += bal
        else:
            total_assets += bal
            if acct.kind in {"savings", "cash_wallet"}:
                by_group["liquid_minor"] += bal
            elif acct.kind in {"fd", "rd"}:
                by_group["fixed_income_minor"] += bal
            elif acct.kind in {"stock", "mutual_fund"}:
                by_group["market_minor"] += bal
            elif acct.kind == "crypto":
                by_group["crypto_minor"] += bal
            elif acct.kind in {"property", "vehicle"}:
                by_group["property_vehicle_minor"] += bal
            else:
                by_group["offline_retirement_minor"] += bal
        items.append(
            serialize_account(
                acct,
                pending_links=pending_counts.get(acct.id, 0),
                converted_balance_minor=bal,
                base_currency=base_cur,
            )
        )

    debt_to_asset_pct = round((total_liabilities / total_assets) * 100.0, 1) if total_assets > 0 else 0.0
    return {
        "items": items,
        "summary": {
            "base_currency": base_cur,
            "total_assets_minor": total_assets,
            "total_liabilities_minor": total_liabilities,
            "net_worth_minor": total_assets - total_liabilities,
            "debt_to_asset_pct": debt_to_asset_pct,
            **by_group,
        },
    }


def create_account(db: Session, *, user_id: int, payload: AccountCreate) -> Account:
    is_liab = payload.is_liability if payload.is_liability is not None else (payload.kind in LIABILITY_KINDS)
    balance_minor = _compute_derived_balance(payload.kind, payload.metadata, payload.current_balance_minor)
    acct = Account(
        user_id=user_id,
        name=payload.name.strip(),
        kind=payload.kind,
        institution=payload.institution.strip(),
        account_mask=payload.account_mask.strip()[-4:] if payload.account_mask.strip() else "",
        currency=payload.currency.strip().upper(),
        is_liability=is_liab,
        current_balance_minor=balance_minor,
        balance_as_of=payload.balance_as_of or date.today(),
        metadata_json=payload.metadata,
    )
    db.add(acct)
    db.flush()
    db.add(
        PortfolioValuation(
            user_id=user_id,
            account_id=acct.id,
            as_of_date=acct.balance_as_of or date.today(),
            value_minor=balance_minor,
            source="initial",
        )
    )
    record_audit(
        db,
        user_id=user_id,
        action="account.create",
        resource_type="account",
        resource_id=str(acct.id),
        meta={"kind": acct.kind, "institution": acct.institution},
    )
    db.commit()
    return acct


def update_account(db: Session, *, user_id: int, acct: Account, payload: AccountUpdate) -> Account:
    if payload.name is not None:
        acct.name = payload.name.strip()
    if payload.institution is not None:
        acct.institution = payload.institution.strip()
    if payload.account_mask is not None:
        acct.account_mask = payload.account_mask.strip()[-4:] if payload.account_mask.strip() else ""
    if payload.currency is not None:
        acct.currency = payload.currency.strip().upper()
    if payload.is_liability is not None:
        acct.is_liability = payload.is_liability
    if payload.metadata is not None:
        acct.metadata_json = payload.metadata
    if payload.current_balance_minor is not None:
        acct.current_balance_minor = payload.current_balance_minor
    elif payload.metadata is not None and acct.kind == "gold":
        acct.current_balance_minor = _compute_derived_balance("gold", payload.metadata, None)
    if payload.balance_as_of is not None:
        acct.balance_as_of = payload.balance_as_of
    if payload.is_archived is not None:
        acct.is_archived = payload.is_archived

    record_audit(
        db,
        user_id=user_id,
        action="account.update",
        resource_type="account",
        resource_id=str(acct.id),
        meta={"kind": acct.kind},
    )
    db.commit()
    return acct


def add_valuation(
    db: Session, *, user_id: int, acct: Account, payload: ValuationCreate
) -> PortfolioValuation:
    val = PortfolioValuation(
        user_id=user_id,
        account_id=acct.id,
        as_of_date=payload.as_of_date,
        value_minor=payload.value_minor,
        source="manual",
        notes=payload.notes.strip(),
    )
    db.add(val)
    acct.current_balance_minor = payload.value_minor
    acct.balance_as_of = payload.as_of_date
    db.flush()
    record_audit(
        db,
        user_id=user_id,
        action="account.valuation",
        resource_type="account",
        resource_id=str(acct.id),
        meta={"as_of_date": payload.as_of_date.isoformat(), "value_minor": payload.value_minor},
    )
    db.commit()
    return val


def ensure_cash_wallet(db: Session, *, user_id: int) -> Account:
    existing = (
        db.query(Account)
        .filter(Account.user_id == user_id, Account.kind == "cash_wallet", Account.is_archived.is_(False))
        .first()
    )
    if existing:
        return existing
    wallet = Account(
        user_id=user_id,
        name="Cash Wallet",
        kind="cash_wallet",
        institution="Cash",
        currency="INR",
        is_liability=False,
        current_balance_minor=0,
        balance_as_of=date.today(),
    )
    db.add(wallet)
    db.flush()
    return wallet
