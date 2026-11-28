from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.tables import Account, Category, RecurringSeries, Transaction, User
from app.services.accounts import list_accounts_with_summary
from app.services.fx import convert_minor, get_usd_rates


def resolve_date_range(
    *,
    preset: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    fy_start_month: int = 4,
    today: date | None = None,
    db: Session | None = None,
    user_id: int | None = None,
) -> tuple[date, date, str]:
    now = today or date.today()
    if date_from and date_to:
        if date_from > date_to:
            date_from, date_to = date_to, date_from
        return date_from, date_to, "custom"

    key = (preset or "1M").strip().upper()
    if key == "ALL":
        if db is not None and user_id is not None:
            min_d, max_d = (
                db.query(func.min(Transaction.txn_date), func.max(Transaction.txn_date))
                .filter(Transaction.user_id == user_id)
                .one()
            )
            if min_d and max_d:
                return min_d, max_d, "All"
        return now - timedelta(days=364), now, "All"
    if key == "7D":
        return now - timedelta(days=6), now, "7d"
    if key == "14D":
        return now - timedelta(days=13), now, "14d"
    if key == "1M":
        return now - timedelta(days=29), now, "1M"
    if key == "3M":
        return now - timedelta(days=89), now, "3M"
    if key == "6M":
        return now - timedelta(days=179), now, "6M"
    if key == "1Y":
        return now - timedelta(days=364), now, "1Y"
    if key == "FY":
        fy_year = now.year if now.month >= fy_start_month else now.year - 1
        start = date(fy_year, fy_start_month, 1)
        return start, now, "FY"
    return now - timedelta(days=29), now, "1M"


def _is_paired_internal_transfer(t: Transaction) -> bool:
    return t.txn_type == "transfer" and t.transfer_group_id is not None


def _counts_as_inflow(t: Transaction) -> bool:
    """Count explicit income AND unpaired credits entering tracked accounts.

    Paired self-transfers (transfer_group_id != None) are strictly excluded so
    moving money between two tracked accounts never double-counts inflow.
    Refunds are netted against gross_expense instead of inflating inflow.
    """
    if _is_paired_internal_transfer(t):
        return False
    if t.txn_type == "income":
        return True
    return t.direction == "credit" and t.txn_type not in {"refund", "investment_flow"}


def _compute_period_kpis(
    txns: list[Transaction],
    *,
    cash_withdrawal_as_expense: bool = False,
    acct_currency_map: dict[int, str] | None = None,
    base_currency: str = "INR",
    usd_rates: dict[str, Decimal] | None = None,
) -> dict:
    inflow = 0
    gross_expense = 0
    refunds = 0
    investments = 0
    transfers = 0
    cash_withdrawals = 0

    for t in txns:
        amt = (
            convert_minor(
                t.amount_minor,
                acct_currency_map.get(t.account_id, base_currency),
                base_currency,
                usd_rates,
            )
            if acct_currency_map is not None and usd_rates is not None
            else t.amount_minor
        )
        if _is_paired_internal_transfer(t):
            transfers += amt
        elif _counts_as_inflow(t):
            inflow += amt
        elif t.txn_type == "expense":
            gross_expense += amt
        elif t.txn_type == "refund":
            refunds += amt
        elif t.txn_type == "investment_flow":
            investments += amt
        elif t.txn_type == "transfer":
            transfers += amt
        elif t.txn_type == "cash_withdrawal":
            cash_withdrawals += amt
            if cash_withdrawal_as_expense:
                gross_expense += amt

    true_spend = max(0, gross_expense - refunds)
    net_savings = inflow - true_spend
    savings_rate_pct = round((net_savings / inflow) * 100.0, 1) if inflow > 0 else 0.0
    return {
        "inflow_minor": inflow,
        "true_spend_minor": true_spend,
        "refunds_minor": refunds,
        "net_savings_minor": net_savings,
        "savings_rate_pct": savings_rate_pct,
        "investments_minor": investments,
        "transfers_minor": transfers,
        "cash_withdrawals_minor": cash_withdrawals,
    }


def _bucket_key(d: date, bucket: str) -> str:
    if bucket == "day":
        return d.isoformat()
    if bucket == "week":
        monday = d - timedelta(days=d.weekday())
        return monday.isoformat()
    return f"{d.year}-{d.month:02d}-01"


def get_overview_analytics(
    db: Session,
    *,
    user_id: int,
    start_date: date,
    end_date: date,
    account_id: int | None = None,
    label: str = "custom",
    cash_withdrawal_as_expense: bool = False,
) -> dict:
    span_days = max(1, (end_date - start_date).days + 1)
    prev_end = start_date - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)

    bucket = "day" if span_days <= 45 else ("week" if span_days <= 185 else "month")

    def _query(s: date, e: date) -> list[Transaction]:
        q = db.query(Transaction).filter(
            Transaction.user_id == user_id,
            Transaction.txn_date >= s,
            Transaction.txn_date <= e,
        )
        if account_id is not None:
            q = q.filter(Transaction.account_id == account_id)
        return q.order_by(Transaction.txn_date.asc(), Transaction.id.asc()).all()

    user = db.get(User, user_id)
    base_cur = (user.default_currency if user else "INR") or "INR"
    usd_rates, _ = get_usd_rates(db)
    acct_currency_map = {a.id: a.currency for a in db.query(Account).filter(Account.user_id == user_id).all()}

    curr_txns = _query(start_date, end_date)
    prev_txns = _query(prev_start, prev_end)

    curr_kpis = _compute_period_kpis(
        curr_txns,
        cash_withdrawal_as_expense=cash_withdrawal_as_expense,
        acct_currency_map=acct_currency_map,
        base_currency=base_cur,
        usd_rates=usd_rates,
    )
    prev_kpis = _compute_period_kpis(
        prev_txns,
        cash_withdrawal_as_expense=cash_withdrawal_as_expense,
        acct_currency_map=acct_currency_map,
        base_currency=base_cur,
        usd_rates=usd_rates,
    )

    acct_summary = list_accounts_with_summary(db, user_id=user_id, base_currency=base_cur)["summary"]
    curr_kpis["net_worth_minor"] = acct_summary["net_worth_minor"]
    curr_kpis["total_assets_minor"] = acct_summary["total_assets_minor"]
    curr_kpis["total_liabilities_minor"] = acct_summary["total_liabilities_minor"]
    curr_kpis["prev"] = prev_kpis

    cats = {c.id: c for c in db.query(Category).filter(Category.user_id == user_id).all()}

    # Trend series
    trend_map: dict[str, dict[str, int]] = defaultdict(
        lambda: {"inflow_minor": 0, "outflow_minor": 0, "investment_minor": 0}
    )
    cat_totals: dict[int | None, dict] = {}
    merchant_totals: dict[str, dict] = {}
    heatmap_map: dict[str, int] = defaultdict(int)

    for t in curr_txns:
        b = _bucket_key(t.txn_date, bucket)
        if _is_paired_internal_transfer(t):
            continue
        amt = convert_minor(
            t.amount_minor,
            acct_currency_map.get(t.account_id, base_cur),
            base_cur,
            usd_rates,
        )
        if _counts_as_inflow(t):
            trend_map[b]["inflow_minor"] += amt
        elif t.txn_type == "expense" or (cash_withdrawal_as_expense and t.txn_type == "cash_withdrawal"):
            trend_map[b]["outflow_minor"] += amt
            heatmap_map[t.txn_date.isoformat()] += amt

            cat = cats.get(t.category_id) if t.category_id else None
            c_entry = cat_totals.setdefault(
                t.category_id,
                {
                    "category_id": t.category_id,
                    "name": cat.name if cat else "Uncategorized",
                    "color_token": cat.color_token if cat else "med",
                    "amount_minor": 0,
                    "count": 0,
                },
            )
            c_entry["amount_minor"] += amt
            c_entry["count"] += 1

            m_name = t.enrichment_title or t.merchant_clean or "Unknown"
            m_entry = merchant_totals.setdefault(
                m_name,
                {"merchant": m_name, "amount_minor": 0, "count": 0, "category": c_entry["name"]},
            )
            m_entry["amount_minor"] += amt
            m_entry["count"] += 1
        elif t.txn_type == "refund":
            trend_map[b]["outflow_minor"] = max(0, trend_map[b]["outflow_minor"] - amt)
            if t.category_id in cat_totals:
                cat_totals[t.category_id]["amount_minor"] = max(
                    0, cat_totals[t.category_id]["amount_minor"] - amt
                )
        elif t.txn_type == "investment_flow":
            trend_map[b]["investment_minor"] += amt

    trend = [
        {
            "bucket": b,
            "inflow_minor": v["inflow_minor"],
            "outflow_minor": v["outflow_minor"],
            "net_minor": v["inflow_minor"] - v["outflow_minor"],
            "investment_minor": v["investment_minor"],
        }
        for b, v in sorted(trend_map.items())
    ]

    categories_out = sorted(cat_totals.values(), key=lambda x: x["amount_minor"], reverse=True)
    merchants_out = sorted(merchant_totals.values(), key=lambda x: x["amount_minor"], reverse=True)[:10]
    heatmap_out = [{"date": d, "amount_minor": amt} for d, amt in sorted(heatmap_map.items())]

    recurring = (
        db.query(RecurringSeries)
        .filter(RecurringSeries.user_id == user_id, RecurringSeries.status == "active")
        .order_by(RecurringSeries.typical_amount_minor.desc())
        .all()
    )
    monthly_commitment = 0
    for r in recurring:
        if r.direction != "debit":
            continue
        if r.cadence == "monthly":
            monthly_commitment += r.typical_amount_minor
        elif r.cadence == "quarterly":
            monthly_commitment += r.typical_amount_minor // 3
        elif r.cadence == "yearly":
            monthly_commitment += r.typical_amount_minor // 12

    needs_review_count = (
        db.query(Transaction)
        .filter(Transaction.user_id == user_id, Transaction.needs_review.is_(True))
        .count()
    )
    account_count = (
        db.query(Account).filter(Account.user_id == user_id, Account.is_archived.is_(False)).count()
    )

    return {
        "range": {
            "label": label,
            "from": start_date.isoformat(),
            "to": end_date.isoformat(),
            "bucket": bucket,
        },
        "kpis": curr_kpis,
        "trend": trend,
        "categories": categories_out,
        "top_merchants": merchants_out,
        "heatmap": heatmap_out,
        "recurring_summary": {
            "active_count": len(recurring),
            "monthly_commitment_minor": monthly_commitment,
            "upcoming": [
                {
                    "id": r.id,
                    "merchant_clean": r.merchant_clean,
                    "cadence": r.cadence,
                    "typical_amount_minor": r.typical_amount_minor,
                    "next_expected_date": r.next_expected_date.isoformat() if r.next_expected_date else None,
                    "price_changed": r.price_changed,
                }
                for r in recurring[:6]
            ],
        },
        "meta": {
            "needs_review_count": needs_review_count,
            "account_count": account_count,
            "transaction_count": len(curr_txns),
        },
    }
