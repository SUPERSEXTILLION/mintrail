import uuid
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy.orm import Session

from app.core.dedup import normalize_utr
from app.models.tables import Account, EnrichmentRecord, RecurringSeries, Transaction, User
from app.services.accounts import ensure_cash_wallet

_CRED_COIN_TOLERANCE_MINOR = 5000  # Up to INR 50.00 reward/coin delta on CRED bill payments


@dataclass
class ReconciliationSummary:
    transfers_paired: int = 0
    ach_reversals_paired: int = 0
    enrichments_matched: int = 0
    atm_linked: int = 0
    portfolio_links_suggested: int = 0
    recurring_updated: int = 0


def _owner_name_tokens(user: User | None) -> set[str]:
    if not user or not user.display_name:
        return set()
    return {tok.lower() for tok in user.display_name.split() if len(tok) >= 3}


def _looks_like_self_transfer(txn: Transaction, owner_tokens: set[str]) -> bool:
    haystack = f"{txn.merchant_clean} {txn.raw_narration} {txn.upi_remark}".lower()
    if any(kw in haystack for kw in ("self", "transfer to", "saving", "own account")):
        return True
    return bool(
        owner_tokens and sum(1 for tok in owner_tokens if tok in haystack) >= min(2, len(owner_tokens))
    )


def _pair_cross_account_transfers(db: Session, *, user: User, txns: list[Transaction]) -> int:
    owner_tokens = _owner_name_tokens(user)
    unlinked = [t for t in txns if t.transfer_group_id is None]
    debits = [t for t in unlinked if t.direction == "debit"]
    credits = [t for t in unlinked if t.direction == "credit"]
    used_credit_ids: set[int] = set()
    paired = 0

    # Pass 1: Exact UTR + amount across different accounts
    credits_by_utr: dict[tuple[str, int], list[Transaction]] = {}
    for cr in credits:
        utr = normalize_utr(cr.utr_ref)
        if utr:
            credits_by_utr.setdefault((utr, cr.amount_minor), []).append(cr)

    for dr in debits:
        utr = normalize_utr(dr.utr_ref)
        if not utr:
            continue
        candidates = credits_by_utr.get((utr, dr.amount_minor), [])
        for cr in candidates:
            if cr.id in used_credit_ids or cr.account_id == dr.account_id:
                continue
            group_id = str(uuid.uuid4())
            dr.transfer_group_id = group_id
            cr.transfer_group_id = group_id
            dr.txn_type = "transfer"
            cr.txn_type = "transfer"
            dr.needs_review = False
            cr.needs_review = False
            used_credit_ids.add(cr.id)
            paired += 1
            break

    # Pass 2: Fuzzy same-amount, opposite direction, different account within +/- 1 day + self cue
    # Index credits by exact amount so lookup is O(N) instead of O(N^2)
    credits_by_amount: dict[int, list[Transaction]] = {}
    for cr in credits:
        if cr.id not in used_credit_ids and cr.transfer_group_id is None:
            credits_by_amount.setdefault(cr.amount_minor, []).append(cr)

    for dr in debits:
        if dr.transfer_group_id is not None:
            continue
        if not _looks_like_self_transfer(dr, owner_tokens):
            continue
        for cr in credits_by_amount.get(dr.amount_minor, ()):
            if cr.id in used_credit_ids or cr.transfer_group_id is not None:
                continue
            if cr.account_id == dr.account_id:
                continue
            if abs((cr.txn_date - dr.txn_date).days) > 1:
                continue
            group_id = str(uuid.uuid4())
            dr.transfer_group_id = group_id
            cr.transfer_group_id = group_id
            dr.txn_type = "transfer"
            cr.txn_type = "transfer"
            dr.needs_review = False
            cr.needs_review = False
            used_credit_ids.add(cr.id)
            paired += 1
            break

    return paired


def _pair_same_day_ach_reversals(txns: list[Transaction]) -> int:
    paired = 0
    by_key: dict[tuple[int, object, int], list[Transaction]] = {}
    for t in txns:
        if t.transfer_group_id is not None:
            continue
        nar = (t.raw_narration or "").upper()
        if t.payment_channel == "ach" or "ACH" in nar or "REVERSAL" in nar:
            by_key.setdefault((t.account_id, t.txn_date, t.amount_minor), []).append(t)

    for group in by_key.values():
        debits = [t for t in group if t.direction == "debit"]
        credits = [t for t in group if t.direction == "credit"]
        for dr, cr in zip(debits, credits, strict=False):
            gid = str(uuid.uuid4())
            dr.transfer_group_id = gid
            cr.transfer_group_id = gid
            dr.txn_type = "transfer"
            cr.txn_type = "transfer"
            dr.needs_review = False
            cr.needs_review = False
            paired += 1
    return paired


def _match_enrichments(db: Session, *, user_id: int, txns: list[Transaction]) -> int:
    records = (
        db.query(EnrichmentRecord)
        .filter(
            EnrichmentRecord.user_id == user_id,
            EnrichmentRecord.status == "success",
            EnrichmentRecord.matched_transaction_id.is_(None),
        )
        .all()
    )
    if not records:
        return 0

    matched = 0
    txns_by_utr: dict[str, list[Transaction]] = {}
    txns_by_date_dir: dict[tuple[object, str], list[Transaction]] = {}
    for t in txns:
        utr = normalize_utr(t.utr_ref)
        if utr:
            txns_by_utr.setdefault(utr, []).append(t)
        txns_by_date_dir.setdefault((t.txn_date, t.direction), []).append(t)

    used_txn_ids: set[int] = set()
    for rec in records:
        target: Transaction | None = None
        utr = normalize_utr(rec.utr_ref)
        if utr and utr in txns_by_utr:
            for cand in txns_by_utr[utr]:
                if cand.id not in used_txn_ids and cand.direction == rec.direction:
                    target = cand
                    break

        if target is None:
            # Match by date (+/-1 day) indexed bucket and exact or CRED coin-discount tolerance (<= INR 50)
            best_diff = _CRED_COIN_TOLERANCE_MINOR + 1
            candidate_dates = (
                rec.txn_date,
                rec.txn_date - timedelta(days=1),
                rec.txn_date + timedelta(days=1),
            )
            for d_key in candidate_dates:
                for cand in txns_by_date_dir.get((d_key, rec.direction), ()):
                    if cand.id in used_txn_ids:
                        continue
                    diff = abs(rec.amount_minor - cand.amount_minor)
                    if diff == 0:
                        target = cand
                        break
                    if (
                        rec.provider.lower() == "cred"
                        and diff <= _CRED_COIN_TOLERANCE_MINOR
                        and "cred" in f"{cand.merchant_clean} {cand.raw_narration}".lower()
                        and diff < best_diff
                    ):
                        best_diff = diff
                        target = cand
                if target is not None and abs(rec.amount_minor - target.amount_minor) == 0:
                    break

        if target is not None:
            rec.matched_transaction_id = target.id
            if rec.display_title and not target.enrichment_title:
                target.enrichment_title = rec.display_title
            used_txn_ids.add(target.id)
            matched += 1

    return matched


def _link_atm_and_suggest_portfolio(db: Session, *, user_id: int, txns: list[Transaction]) -> tuple[int, int]:
    accounts = db.query(Account).filter(Account.user_id == user_id, Account.is_archived.is_(False)).all()
    by_kind: dict[str, list[Account]] = {}
    for acct in accounts:
        by_kind.setdefault(acct.kind, []).append(acct)

    atm_linked = 0
    suggested = 0
    cash_wallet: Account | None = (by_kind.get("cash_wallet") or [None])[0]

    for txn in txns:
        haystack = f"{txn.raw_narration} {txn.merchant_clean} {txn.upi_remark}".lower()

        # ATM withdrawals -> Cash Wallet
        if txn.direction == "debit" and (
            txn.payment_channel == "atm"
            or "atm wdl" in haystack
            or "atm cash" in haystack
            or haystack.startswith("atw/")
            or "atw-" in haystack
        ):
            if cash_wallet is None:
                cash_wallet = ensure_cash_wallet(db, user_id=user_id)
            txn.txn_type = "cash_withdrawal"
            txn.linked_asset_account_id = cash_wallet.id
            txn.needs_review = False
            atm_linked += 1
            continue

        if txn.linked_asset_account_id is not None or txn.suggested_asset_account_id is not None:
            continue

        # Detect investment / offline wealth / loan flows
        target_kind: str | None = None
        if any(k in haystack for k in ("for tdr", "for stdr", "fixed deposit", "int trf frm")):
            target_kind = "fd"
        elif any(k in haystack for k in ("rdinstallment", "gold rd", "recurring deposit")):
            target_kind = "rd"
        elif any(k in haystack for k in ("groww", "mutual fund", "redemption", "sip", "zerodha", "kuvera")):
            target_kind = "mutual_fund"
        elif any(k in haystack for k in ("gold", "saigold", "jewel", "sgb")):
            target_kind = "gold"
        elif any(k in haystack for k in ("chiti", "chit fund")):
            target_kind = "chit"
        elif any(k in haystack for k in ("emi", "loan")):
            target_kind = "loan"

        if target_kind:
            if target_kind != "loan":
                txn.txn_type = "investment_flow"
            candidates = by_kind.get(target_kind, [])
            if candidates:
                # Pick closest institution/name match, else first account of that kind
                picked = candidates[0]
                for cand in candidates:
                    if cand.institution and cand.institution.lower() in haystack:
                        picked = cand
                        break
                    if cand.name.lower() in haystack:
                        picked = cand
                        break
                txn.suggested_asset_account_id = picked.id
                suggested += 1

    return atm_linked, suggested


def _detect_recurring_series(db: Session, *, user_id: int, txns: list[Transaction]) -> int:
    groups: dict[tuple[str, str], list[Transaction]] = {}
    for t in txns:
        if t.txn_type in {"transfer", "cash_withdrawal"}:
            continue
        key_name = (t.merchant_clean or "").strip()
        if not key_name:
            continue
        groups.setdefault((key_name.lower(), t.direction), []).append(t)

    updated = 0
    for (_key, direction), items in groups.items():
        if len(items) < 2:
            continue
        items.sort(key=lambda x: x.txn_date)
        gaps = [
            (items[i].txn_date - items[i - 1].txn_date).days
            for i in range(1, len(items))
            if (items[i].txn_date - items[i - 1].txn_date).days >= 15
        ]
        if not gaps:
            continue
        avg_gap = sum(gaps) / len(gaps)
        if 25 <= avg_gap <= 35:
            cadence = "monthly"
            step_days = 30
        elif 80 <= avg_gap <= 100:
            cadence = "quarterly"
            step_days = 90
        elif 350 <= avg_gap <= 380:
            cadence = "yearly"
            step_days = 365
        else:
            continue

        amounts = sorted(t.amount_minor for t in items)
        median_amt = amounts[len(amounts) // 2]
        last_txn = items[-1]
        price_changed = abs(last_txn.amount_minor - median_amt) > max(100, int(median_amt * 0.05))

        existing = (
            db.query(RecurringSeries)
            .filter(
                RecurringSeries.user_id == user_id,
                RecurringSeries.merchant_clean == last_txn.merchant_clean,
                RecurringSeries.direction == direction,
            )
            .one_or_none()
        )
        next_date = last_txn.txn_date + timedelta(days=step_days)
        if existing is None:
            db.add(
                RecurringSeries(
                    user_id=user_id,
                    merchant_clean=last_txn.merchant_clean,
                    category_id=last_txn.category_id,
                    direction=direction,
                    cadence=cadence,
                    typical_amount_minor=median_amt,
                    last_amount_minor=last_txn.amount_minor,
                    occurrence_count=len(items),
                    last_seen_date=last_txn.txn_date,
                    next_expected_date=next_date,
                    price_changed=price_changed,
                    status="active",
                )
            )
        else:
            existing.category_id = last_txn.category_id or existing.category_id
            existing.cadence = cadence
            existing.typical_amount_minor = median_amt
            existing.last_amount_minor = last_txn.amount_minor
            existing.occurrence_count = len(items)
            existing.last_seen_date = last_txn.txn_date
            existing.next_expected_date = next_date
            existing.price_changed = price_changed
        updated += 1

    return updated


def run_reconciliation(db: Session, *, user_id: int) -> ReconciliationSummary:
    user = db.get(User, user_id)
    txns = (
        db.query(Transaction)
        .filter(Transaction.user_id == user_id)
        .order_by(Transaction.txn_date.asc(), Transaction.id.asc())
        .all()
    )
    summary = ReconciliationSummary()
    if user is None:
        return summary

    summary.transfers_paired = _pair_cross_account_transfers(db, user=user, txns=txns)
    summary.ach_reversals_paired = _pair_same_day_ach_reversals(txns)
    summary.enrichments_matched = _match_enrichments(db, user_id=user_id, txns=txns)
    summary.atm_linked, summary.portfolio_links_suggested = _link_atm_and_suggest_portfolio(
        db, user_id=user_id, txns=txns
    )
    summary.recurring_updated = _detect_recurring_series(db, user_id=user_id, txns=txns)
    return summary
