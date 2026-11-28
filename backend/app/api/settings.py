from datetime import date
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.models import get_provider_status, resolve_model_tiers
from app.auth.deps import get_current_user, get_db, get_settings
from app.core.config import Settings
from app.core.dedup import build_dedup_key
from app.models.tables import (
    Account,
    AiUsageLog,
    Category,
    MerchantRule,
    PortfolioValuation,
    RecurringSeries,
    StatementImport,
    Transaction,
    User,
)
from app.services.audit import record_audit
from app.services.fx import (
    SUPPORTED_CURRENCIES,
    get_usd_rates,
    refresh_live_fx_rates,
    upsert_fx_rate,
)

router = APIRouter(prefix="/api/v1/settings", tags=["settings"])

_ALLOWED_PROVIDERS = {
    "auto",
    "vertex_ai",
    "google_genai",
    "openai",
    "anthropic",
    "ollama",
    "openai_compatible",
    "none",
}


class SettingsUpdate(BaseModel):
    default_currency: str | None = Field(default=None, max_length=8)
    fy_start_month: int | None = Field(default=None, ge=1, le=12)
    auto_purge_files: bool | None = None
    cash_withdrawal_as_expense: bool | None = None
    llm_provider: str | None = Field(default=None, max_length=32)
    llm_base_url: str | None = Field(default=None, max_length=256)
    models: dict[str, str] | None = None


class FxRateOverride(BaseModel):
    currency: str = Field(min_length=3, max_length=8)
    rate_per_usd: float = Field(gt=0)


class BackupRestorePayload(BaseModel):
    schema_version: int = 2
    accounts: list[dict[str, Any]] = Field(default_factory=list)
    categories: list[dict[str, Any]] = Field(default_factory=list)
    rules: list[dict[str, Any]] = Field(default_factory=list)
    transactions: list[dict[str, Any]] = Field(default_factory=list)
    portfolio_valuations: list[dict[str, Any]] = Field(default_factory=list)


@router.get("")
def get_user_settings(
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    status = get_provider_status(settings, user.model_overrides_json)
    return {
        "default_currency": user.default_currency,
        "fy_start_month": user.fy_start_month,
        "auto_purge_files": user.auto_purge_files,
        "cash_withdrawal_as_expense": user.cash_withdrawal_as_expense,
        "models": resolve_model_tiers(settings, user.model_overrides_json),
        "llm_provider": status["selected_provider"],
        "active_provider": status["active_provider"],
        "ai_configured": status["ai_configured"],
        "llm_base_url": status["base_url"],
        "providers": status["providers"],
        "provider_presets": status["provider_presets"],
        "vertex_configured": status["ai_configured"],
        "gcp_project_id": settings.gcp_project_id,
        "vertex_location": settings.vertex_location,
    }


@router.patch("")
def update_user_settings(
    body: SettingsUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if body.default_currency is not None:
        user.default_currency = body.default_currency.strip().upper()
    if body.fy_start_month is not None:
        user.fy_start_month = body.fy_start_month
    if body.auto_purge_files is not None:
        user.auto_purge_files = body.auto_purge_files
    if body.cash_withdrawal_as_expense is not None:
        user.cash_withdrawal_as_expense = body.cash_withdrawal_as_expense

    overrides = dict(user.model_overrides_json or {})
    if body.llm_provider is not None:
        prov = body.llm_provider.strip().lower()
        if prov not in _ALLOWED_PROVIDERS:
            raise HTTPException(status_code=400, detail=f"Unsupported llm_provider: {prov}")
        overrides["provider"] = prov
    if body.llm_base_url is not None:
        url = body.llm_base_url.strip()
        if url and not (url.startswith("http://") or url.startswith("https://")):
            raise HTTPException(status_code=400, detail="llm_base_url must start with http:// or https://")
        if url:
            overrides["base_url"] = url
        else:
            overrides.pop("base_url", None)
    if body.models is not None:
        allowed_keys = {"fast", "vision", "reconciler", "advisor"}
        for k, v in body.models.items():
            if k in allowed_keys:
                val = str(v).strip()
                if val:
                    overrides[k] = val
                else:
                    overrides.pop(k, None)
    user.model_overrides_json = overrides

    record_audit(
        db,
        user_id=user.id,
        action="settings.update",
        resource_type="user",
        resource_id=str(user.id),
    )
    db.commit()
    return get_user_settings(user=user, settings=settings)


@router.get("/ai-costs")
def get_ai_costs(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    imports = (
        db.query(StatementImport)
        .filter(StatementImport.user_id == user.id)
        .order_by(StatementImport.created_at.desc())
        .limit(100)
        .all()
    )
    chat_logs = (
        db.query(AiUsageLog)
        .filter(AiUsageLog.user_id == user.id)
        .order_by(AiUsageLog.created_at.desc())
        .limit(200)
        .all()
    )
    import_usd = sum(i.estimated_cost_usd for i in imports)
    chat_usd = sum(c.estimated_cost_usd for c in chat_logs)
    total_usd = round(import_usd + chat_usd, 6)
    by_model: dict[str, dict[str, int]] = {}
    for imp in imports:
        for mid, usage in (imp.token_usage_json or {}).items():
            entry = by_model.setdefault(mid, {"input_tokens": 0, "output_tokens": 0})
            entry["input_tokens"] += int(usage.get("input_tokens", 0))
            entry["output_tokens"] += int(usage.get("output_tokens", 0))
    for log in chat_logs:
        entry = by_model.setdefault(log.model_id, {"input_tokens": 0, "output_tokens": 0})
        entry["input_tokens"] += int(log.input_tokens)
        entry["output_tokens"] += int(log.output_tokens)
    return {
        "total_estimated_cost_usd": total_usd,
        "import_count": len(imports),
        "chat_count": len(chat_logs),
        "chat_cost_usd": round(chat_usd, 6),
        "by_model": by_model,
        "recent": [
            {
                "id": imp.id,
                "file_name": imp.file_name,
                "rows_inserted": imp.rows_inserted,
                "estimated_cost_usd": imp.estimated_cost_usd,
                "created_at": imp.created_at.isoformat() if imp.created_at else None,
            }
            for imp in imports[:20]
        ],
    }


def _serialize_fx_payload(db: Session, base_currency: str) -> dict:
    base_cur = (base_currency or "INR").strip().upper()
    rates, meta = get_usd_rates(db)
    base_per_usd = rates.get(base_cur, Decimal("1.0"))
    items = []
    for cur in SUPPORTED_CURRENCIES:
        cur_per_usd = rates.get(cur, Decimal("1.0"))
        # How many units of base_currency equal 1 unit of cur
        rate_to_base = (base_per_usd / cur_per_usd) if cur_per_usd > 0 else Decimal("1.0")
        info = meta.get(cur, {})
        items.append(
            {
                "currency": cur,
                "rate_per_usd": f"{cur_per_usd:.4f}",
                "rate_to_base": f"{rate_to_base:.4f}",
                "source": info.get("source", "default"),
                "updated_at": info.get("updated_at"),
            }
        )
    return {
        "base_currency": base_cur,
        "supported_currencies": list(SUPPORTED_CURRENCIES),
        "rates": items,
    }


@router.get("/fx-rates")
def get_fx_rates_route(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return _serialize_fx_payload(db, user.default_currency)


@router.post("/fx-rates/refresh")
async def refresh_fx_rates_route(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        await refresh_live_fx_rates(db)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"FX refresh failed: {exc}") from exc
    record_audit(
        db,
        user_id=user.id,
        action="settings.fx_refresh",
        resource_type="fx_rate",
        resource_id="USD",
    )
    db.commit()
    return _serialize_fx_payload(db, user.default_currency)


@router.put("/fx-rates")
def override_fx_rate_route(
    body: FxRateOverride,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    code = body.currency.strip().upper()
    if code not in SUPPORTED_CURRENCIES:
        raise HTTPException(status_code=400, detail=f"Unsupported currency: {code}")
    upsert_fx_rate(db, quote_currency=code, rate_per_usd=Decimal(str(body.rate_per_usd)), source="manual")
    record_audit(
        db,
        user_id=user.id,
        action="settings.fx_override",
        resource_type="fx_rate",
        resource_id=code,
        meta={"rate_per_usd": body.rate_per_usd},
    )
    db.commit()
    return _serialize_fx_payload(db, user.default_currency)


@router.get("/backup.json")
def export_backup_json(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    accounts = db.query(Account).filter(Account.user_id == user.id).all()
    categories = db.query(Category).filter(Category.user_id == user.id).all()
    rules = db.query(MerchantRule).filter(MerchantRule.user_id == user.id).all()
    txns = db.query(Transaction).filter(Transaction.user_id == user.id).all()
    recurring = db.query(RecurringSeries).filter(RecurringSeries.user_id == user.id).all()
    valuations = db.query(PortfolioValuation).filter(PortfolioValuation.user_id == user.id).all()
    return {
        "schema_version": 2,
        "accounts": [
            {
                "id": a.id,
                "name": a.name,
                "kind": a.kind,
                "institution": a.institution,
                "account_mask": a.account_mask,
                "currency": a.currency,
                "is_liability": a.is_liability,
                "current_balance_minor": a.current_balance_minor,
                "balance_as_of": a.balance_as_of.isoformat() if a.balance_as_of else None,
                "metadata": a.metadata_json,
                "is_archived": a.is_archived,
            }
            for a in accounts
        ],
        "categories": [
            {
                "id": c.id,
                "name": c.name,
                "kind": c.kind,
                "icon": c.icon,
                "color_token": c.color_token,
                "is_system": c.is_system,
            }
            for c in categories
        ],
        "rules": [
            {
                "pattern": r.pattern,
                "match_field": r.match_field,
                "match_type": r.match_type,
                "category_id": r.category_id,
                "txn_type_override": r.txn_type_override,
                "linked_asset_account_id": r.linked_asset_account_id,
                "priority": r.priority,
            }
            for r in rules
        ],
        "transactions": [
            {
                "dedup_key": t.dedup_key,
                "txn_date": t.txn_date.isoformat(),
                "value_date": t.value_date.isoformat() if t.value_date else None,
                "txn_time": t.txn_time,
                "account_id": t.account_id,
                "direction": t.direction,
                "amount_minor": t.amount_minor,
                "running_balance_minor": t.running_balance_minor,
                "txn_type": t.txn_type,
                "raw_narration": t.raw_narration,
                "merchant_clean": t.merchant_clean,
                "enrichment_title": t.enrichment_title,
                "upi_remark": t.upi_remark,
                "payment_channel": t.payment_channel,
                "utr_ref": t.utr_ref,
                "category_id": t.category_id,
                "categorized_by": t.categorized_by,
                "confidence": t.confidence,
                "needs_review": t.needs_review,
                "transfer_group_id": t.transfer_group_id,
                "linked_asset_account_id": t.linked_asset_account_id,
                "notes": t.notes,
            }
            for t in txns
        ],
        "recurring_series": [
            {
                "merchant_clean": r.merchant_clean,
                "category_id": r.category_id,
                "direction": r.direction,
                "cadence": r.cadence,
                "typical_amount_minor": r.typical_amount_minor,
                "last_amount_minor": r.last_amount_minor,
                "occurrence_count": r.occurrence_count,
                "last_seen_date": r.last_seen_date.isoformat(),
                "next_expected_date": r.next_expected_date.isoformat() if r.next_expected_date else None,
                "status": r.status,
            }
            for r in recurring
        ],
        "portfolio_valuations": [
            {
                "account_id": v.account_id,
                "as_of_date": v.as_of_date.isoformat(),
                "value_minor": v.value_minor,
                "source": v.source,
                "notes": v.notes,
            }
            for v in valuations
        ],
    }


@router.post("/restore.json")
def restore_backup_json(
    body: BackupRestorePayload,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Idempotently restore accounts, categories, rules, transactions, and valuations from backup JSON."""
    acct_id_map: dict[int, int] = {}
    existing_accts = {a.name.lower(): a for a in db.query(Account).filter(Account.user_id == user.id).all()}
    accts_created = 0
    for item in body.accounts:
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        old_id = item.get("id")
        found = existing_accts.get(name.lower())
        if found is None:
            found = Account(
                user_id=user.id,
                name=name,
                kind=str(item.get("kind") or "savings"),
                institution=str(item.get("institution") or ""),
                account_mask=str(item.get("account_mask") or ""),
                currency=str(item.get("currency") or user.default_currency),
                is_liability=bool(item.get("is_liability", False)),
                current_balance_minor=int(item.get("current_balance_minor", 0)),
                balance_as_of=date.fromisoformat(item["balance_as_of"])
                if item.get("balance_as_of")
                else None,
                metadata_json=dict(item.get("metadata") or {}),
                is_archived=bool(item.get("is_archived", False)),
            )
            db.add(found)
            db.flush()
            existing_accts[name.lower()] = found
            accts_created += 1
        if isinstance(old_id, int):
            acct_id_map[old_id] = found.id

    cat_id_map: dict[int, int] = {}
    existing_cats = {c.name.lower(): c for c in db.query(Category).filter(Category.user_id == user.id).all()}
    cats_created = 0
    for item in body.categories:
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        old_id = item.get("id")
        found = existing_cats.get(name.lower())
        if found is None:
            found = Category(
                user_id=user.id,
                name=name,
                kind=str(item.get("kind") or "expense"),
                icon=str(item.get("icon") or "tag"),
                color_token=str(item.get("color_token") or "iris"),
                is_system=bool(item.get("is_system", False)),
            )
            db.add(found)
            db.flush()
            existing_cats[name.lower()] = found
            cats_created += 1
        if isinstance(old_id, int):
            cat_id_map[old_id] = found.id

    rules_created = 0
    for item in body.rules:
        pattern = str(item.get("pattern") or "").strip()
        if not pattern:
            continue
        db.add(
            MerchantRule(
                user_id=user.id,
                match_field=str(item.get("match_field") or "merchant_clean"),
                match_type=str(item.get("match_type") or "contains"),
                pattern=pattern,
                category_id=cat_id_map.get(item.get("category_id"))
                if isinstance(item.get("category_id"), int)
                else None,
                txn_type_override=item.get("txn_type_override"),
                linked_asset_account_id=acct_id_map.get(item.get("linked_asset_account_id"))
                if isinstance(item.get("linked_asset_account_id"), int)
                else None,
                priority=int(item.get("priority", 100)),
            )
        )
        rules_created += 1

    existing_keys = {
        (r[0], r[1])
        for r in db.query(Transaction.account_id, Transaction.dedup_key)
        .filter(Transaction.user_id == user.id)
        .all()
    }
    txns_created = 0
    for idx, item in enumerate(body.transactions):
        old_acct_id = item.get("account_id")
        new_acct_id = acct_id_map.get(old_acct_id) if isinstance(old_acct_id, int) else None
        if new_acct_id is None:
            continue
        txn_date = date.fromisoformat(str(item["txn_date"]))
        direction = str(item.get("direction") or "debit")
        amount_minor = int(item.get("amount_minor") or 0)
        dkey = str(item.get("dedup_key") or "").strip() or build_dedup_key(
            account_id=new_acct_id,
            txn_date=txn_date,
            direction=direction,
            amount_minor=amount_minor,
            raw_narration=str(item.get("raw_narration") or item.get("merchant_clean") or ""),
            utr_ref=item.get("utr_ref"),
            occurrence_index=idx,
        )
        if (new_acct_id, dkey) in existing_keys:
            continue
        existing_keys.add((new_acct_id, dkey))
        old_cat_id = item.get("category_id")
        old_linked_id = item.get("linked_asset_account_id")
        db.add(
            Transaction(
                user_id=user.id,
                account_id=new_acct_id,
                dedup_key=dkey,
                txn_date=txn_date,
                value_date=date.fromisoformat(item["value_date"]) if item.get("value_date") else None,
                txn_time=item.get("txn_time"),
                direction=direction,
                amount_minor=amount_minor,
                running_balance_minor=item.get("running_balance_minor"),
                txn_type=str(item.get("txn_type") or ("income" if direction == "credit" else "expense")),
                raw_narration=str(item.get("raw_narration") or ""),
                merchant_clean=str(item.get("merchant_clean") or ""),
                enrichment_title=item.get("enrichment_title"),
                upi_remark=str(item.get("upi_remark") or ""),
                payment_channel=str(item.get("payment_channel") or "other"),
                utr_ref=item.get("utr_ref"),
                category_id=cat_id_map.get(old_cat_id) if isinstance(old_cat_id, int) else None,
                categorized_by=str(item.get("categorized_by") or "user"),
                confidence=float(item.get("confidence", 1.0)),
                needs_review=bool(item.get("needs_review", False)),
                transfer_group_id=item.get("transfer_group_id"),
                linked_asset_account_id=acct_id_map.get(old_linked_id)
                if isinstance(old_linked_id, int)
                else None,
                notes=str(item.get("notes") or ""),
            )
        )
        txns_created += 1

    valuations_created = 0
    for item in body.portfolio_valuations:
        old_acct_id = item.get("account_id")
        new_acct_id = acct_id_map.get(old_acct_id) if isinstance(old_acct_id, int) else None
        if new_acct_id is None:
            continue
        db.add(
            PortfolioValuation(
                user_id=user.id,
                account_id=new_acct_id,
                as_of_date=date.fromisoformat(str(item["as_of_date"])),
                value_minor=int(item.get("value_minor") or 0),
                source=str(item.get("source") or "restore"),
                notes=str(item.get("notes") or ""),
            )
        )
        valuations_created += 1

    record_audit(
        db,
        user_id=user.id,
        action="settings.restore",
        resource_type="user",
        resource_id=str(user.id),
        meta={
            "accounts": accts_created,
            "categories": cats_created,
            "rules": rules_created,
            "transactions": txns_created,
            "valuations": valuations_created,
        },
    )
    db.commit()
    return {
        "ok": True,
        "restored": {
            "accounts": accts_created,
            "categories": cats_created,
            "rules": rules_created,
            "transactions": txns_created,
            "portfolio_valuations": valuations_created,
        },
    }
