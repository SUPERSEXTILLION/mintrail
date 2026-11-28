from collections import defaultdict
from datetime import date
from typing import Any

from sqlalchemy import func, or_
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.agents.models import GeminiClient, estimate_cost_usd, resolve_model_tiers
from app.core.config import Settings
from app.core.money import format_inr
from app.models.tables import Account, Category, RecurringSeries, Transaction, User
from app.services.accounts import list_accounts_with_summary
from app.services.analytics import (
    _counts_as_inflow,
    _is_paired_internal_transfer,
    get_overview_analytics,
    resolve_date_range,
)


def _parse_optional_date(raw: str | None) -> date | None:
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip()[:10])
    except ValueError:
        return None


def build_advisor_tools(
    *,
    engine: Engine,
    user_id: int,
    fy_start_month: int,
    tools_used: list[str],
) -> list[Any]:
    """Build thread-safe, user-scoped, read-only database tools for Gemini AFC."""

    def get_data_coverage() -> dict:
        """Return the earliest and latest transaction dates, total transaction count, and account count."""
        tools_used.append("get_data_coverage")
        with Session(engine) as tool_db:
            min_d, max_d, total_txns = (
                tool_db.query(
                    func.min(Transaction.txn_date),
                    func.max(Transaction.txn_date),
                    func.count(Transaction.id),
                )
                .filter(Transaction.user_id == user_id)
                .one()
            )
            acct_count = (
                tool_db.query(Account)
                .filter(Account.user_id == user_id, Account.is_archived.is_(False))
                .count()
            )
            needs_review = (
                tool_db.query(Transaction)
                .filter(Transaction.user_id == user_id, Transaction.needs_review.is_(True))
                .count()
            )
            return {
                "earliest_transaction_date": min_d.isoformat() if min_d else None,
                "latest_transaction_date": max_d.isoformat() if max_d else None,
                "total_transactions": int(total_txns or 0),
                "active_accounts": acct_count,
                "needs_review_count": needs_review,
            }

    def get_spending_summary(
        date_from: str = "",
        date_to: str = "",
        account_id: int = 0,
    ) -> dict:
        """Get KPIs, top spending categories, and top merchants for a YYYY-MM-DD range (blank = all time)."""
        tools_used.append("get_spending_summary")
        d_from = _parse_optional_date(date_from)
        d_to = _parse_optional_date(date_to)
        with Session(engine) as tool_db:
            if d_from and d_to:
                s_d, e_d, lbl = resolve_date_range(
                    date_from=d_from,
                    date_to=d_to,
                    fy_start_month=fy_start_month,
                    db=tool_db,
                    user_id=user_id,
                )
            else:
                s_d, e_d, lbl = resolve_date_range(
                    preset="ALL",
                    fy_start_month=fy_start_month,
                    db=tool_db,
                    user_id=user_id,
                )
            ov = get_overview_analytics(
                tool_db,
                user_id=user_id,
                start_date=s_d,
                end_date=e_d,
                account_id=account_id if account_id > 0 else None,
                label=lbl,
            )
            k = ov["kpis"]
            return {
                "period": ov["range"],
                "transaction_count": ov["meta"]["transaction_count"],
                "net_worth": format_inr(k["net_worth_minor"]),
                "inflow": format_inr(k["inflow_minor"]),
                "true_spend": format_inr(k["true_spend_minor"]),
                "refunds": format_inr(k["refunds_minor"]),
                "net_savings": format_inr(k["net_savings_minor"]),
                "savings_rate_pct": k["savings_rate_pct"],
                "investments_added": format_inr(k["investments_minor"]),
                "cash_withdrawals": format_inr(k["cash_withdrawals_minor"]),
                "top_categories": [
                    {
                        "category": c["name"],
                        "spend": format_inr(c["amount_minor"]),
                        "count": c["count"],
                    }
                    for c in ov["categories"][:12]
                ],
                "top_merchants": [
                    {
                        "merchant": m["merchant"],
                        "category": m["category"],
                        "spend": format_inr(m["amount_minor"]),
                        "count": m["count"],
                    }
                    for m in ov["top_merchants"][:10]
                ],
            }

    def get_monthly_breakdown(date_from: str = "", date_to: str = "") -> list[dict]:
        """Get month-by-month inflow, true spend, net savings, and investments (YYYY-MM-DD, blank = all)."""
        tools_used.append("get_monthly_breakdown")
        d_from = _parse_optional_date(date_from)
        d_to = _parse_optional_date(date_to)
        with Session(engine) as tool_db:
            q = tool_db.query(Transaction).filter(Transaction.user_id == user_id)
            if d_from:
                q = q.filter(Transaction.txn_date >= d_from)
            if d_to:
                q = q.filter(Transaction.txn_date <= d_to)
            txns = q.order_by(Transaction.txn_date.asc()).all()

            by_month: dict[str, dict[str, int]] = defaultdict(
                lambda: {"inflow": 0, "expense": 0, "refund": 0, "invest": 0, "count": 0}
            )
            for t in txns:
                ym = t.txn_date.strftime("%Y-%m")
                by_month[ym]["count"] += 1
                if _is_paired_internal_transfer(t):
                    continue
                if _counts_as_inflow(t):
                    by_month[ym]["inflow"] += t.amount_minor
                elif t.txn_type == "expense":
                    by_month[ym]["expense"] += t.amount_minor
                elif t.txn_type == "refund":
                    by_month[ym]["refund"] += t.amount_minor
                elif t.txn_type == "investment_flow":
                    by_month[ym]["invest"] += t.amount_minor

            result = []
            for ym, m in sorted(by_month.items()):
                true_spend = max(0, m["expense"] - m["refund"])
                result.append(
                    {
                        "month": ym,
                        "inflow": format_inr(m["inflow"]),
                        "true_spend": format_inr(true_spend),
                        "net_savings": format_inr(m["inflow"] - true_spend),
                        "investments": format_inr(m["invest"]),
                        "transactions": m["count"],
                    }
                )
            return result

    def search_transactions(
        query: str = "",
        date_from: str = "",
        date_to: str = "",
        category_name: str = "",
        direction: str = "",
        txn_type: str = "",
        sort_by: str = "amount_desc",
        limit: int = 20,
    ) -> dict:
        """Search and rank transactions by merchant/remark/category/date/direction (max 30 rows)."""
        tools_used.append("search_transactions")
        d_from = _parse_optional_date(date_from)
        d_to = _parse_optional_date(date_to)
        cap = max(1, min(30, int(limit or 20)))

        with Session(engine) as tool_db:
            cats = {c.id: c.name for c in tool_db.query(Category).filter(Category.user_id == user_id).all()}
            accts = {a.id: a.name for a in tool_db.query(Account).filter(Account.user_id == user_id).all()}

            q = tool_db.query(Transaction).filter(Transaction.user_id == user_id)
            if d_from:
                q = q.filter(Transaction.txn_date >= d_from)
            if d_to:
                q = q.filter(Transaction.txn_date <= d_to)
            if direction in {"debit", "credit"}:
                q = q.filter(Transaction.direction == direction)
            if txn_type:
                q = q.filter(Transaction.txn_type == txn_type)
            if category_name.strip():
                needle = category_name.strip().lower()
                matching_cat_ids = [cid for cid, cname in cats.items() if needle in cname.lower()]
                if matching_cat_ids:
                    q = q.filter(Transaction.category_id.in_(matching_cat_ids))
                else:
                    return {"total_matching": 0, "total_amount": format_inr(0), "transactions": []}
            if query.strip():
                like = f"%{query.strip()}%"
                q = q.filter(
                    or_(
                        Transaction.merchant_clean.ilike(like),
                        Transaction.enrichment_title.ilike(like),
                        Transaction.upi_remark.ilike(like),
                        Transaction.raw_narration.ilike(like),
                    )
                )

            total_count = q.count()
            total_scalar = q.with_entities(func.coalesce(func.sum(Transaction.amount_minor), 0)).scalar()
            total_minor = int(total_scalar or 0)

            if sort_by == "date_desc":
                q = q.order_by(Transaction.txn_date.desc(), Transaction.id.desc())
            elif sort_by == "date_asc":
                q = q.order_by(Transaction.txn_date.asc(), Transaction.id.asc())
            else:
                q = q.order_by(Transaction.amount_minor.desc(), Transaction.txn_date.desc())

            rows = q.limit(cap).all()
            return {
                "total_matching": total_count,
                "total_amount": format_inr(total_minor),
                "transactions": [
                    {
                        "date": t.txn_date.isoformat(),
                        "merchant": t.enrichment_title or t.merchant_clean,
                        "category": cats.get(t.category_id or -1, "Uncategorized"),
                        "account": accts.get(t.account_id, ""),
                        "direction": t.direction,
                        "txn_type": t.txn_type,
                        "amount": format_inr(t.amount_minor),
                        "remark": t.upi_remark or "",
                    }
                    for t in rows
                ],
            }

    def list_accounts() -> dict:
        """List all tracked bank accounts, cards, FDs, RDs, stocks, MFs, EPF, gold, chits, and loans."""
        tools_used.append("list_accounts")
        with Session(engine) as tool_db:
            data = list_accounts_with_summary(tool_db, user_id=user_id)
            s = data["summary"]
            return {
                "summary": {
                    "net_worth": format_inr(s["net_worth_minor"]),
                    "total_assets": format_inr(s["total_assets_minor"]),
                    "total_liabilities": format_inr(s["total_liabilities_minor"]),
                    "liquid_cash_and_banks": format_inr(s["liquid_minor"]),
                    "fixed_income_fd_rd": format_inr(s["fixed_income_minor"]),
                    "market_stocks_mf": format_inr(s["market_minor"]),
                    "offline_gold_chits_epf": format_inr(s["offline_retirement_minor"]),
                },
                "accounts": [
                    {
                        "id": a["id"],
                        "name": a["name"],
                        "kind": a["kind"],
                        "institution": a["institution"],
                        "is_liability": a["is_liability"],
                        "balance": format_inr(a["current_balance_minor"]),
                    }
                    for a in data["items"]
                ],
            }

    def list_recurring_commitments() -> dict:
        """List all auto-detected recurring bills, subscriptions, EMIs, SIPs, and payroll."""
        tools_used.append("list_recurring_commitments")
        with Session(engine) as tool_db:
            cats = {c.id: c.name for c in tool_db.query(Category).filter(Category.user_id == user_id).all()}
            rows = (
                tool_db.query(RecurringSeries)
                .filter(RecurringSeries.user_id == user_id, RecurringSeries.status == "active")
                .order_by(RecurringSeries.typical_amount_minor.desc())
                .all()
            )
            return {
                "active_count": len(rows),
                "series": [
                    {
                        "merchant": r.merchant_clean,
                        "category": cats.get(r.category_id or -1, "Uncategorized"),
                        "direction": r.direction,
                        "cadence": r.cadence,
                        "typical_amount": format_inr(r.typical_amount_minor),
                        "last_amount": format_inr(r.last_amount_minor),
                        "occurrences": r.occurrence_count,
                        "next_expected_date": (
                            r.next_expected_date.isoformat() if r.next_expected_date else None
                        ),
                        "price_changed": r.price_changed,
                    }
                    for r in rows
                ],
            }

    return [
        get_data_coverage,
        get_spending_summary,
        get_monthly_breakdown,
        search_transactions,
        list_accounts,
        list_recurring_commitments,
    ]


async def answer_financial_question(
    *,
    db: Session,
    settings: Settings,
    user: User,
    question: str,
    start_date: date,
    end_date: date,
    history: list[dict[str, str]] | None = None,
    gemini: GeminiClient | None = None,
) -> dict:
    overview = get_overview_analytics(db, user_id=user.id, start_date=start_date, end_date=end_date)
    kpis = overview["kpis"]
    min_d, max_d, total_all_txns = (
        db.query(
            func.min(Transaction.txn_date),
            func.max(Transaction.txn_date),
            func.count(Transaction.id),
        )
        .filter(Transaction.user_id == user.id)
        .one()
    )

    context = {
        "active_window": overview["range"],
        "active_window_transaction_count": overview["meta"]["transaction_count"],
        "vault_coverage": {
            "earliest_date": min_d.isoformat() if min_d else None,
            "latest_date": max_d.isoformat() if max_d else None,
            "total_transactions_in_vault": int(total_all_txns or 0),
        },
        "net_worth": format_inr(kpis["net_worth_minor"]),
        "inflow": format_inr(kpis["inflow_minor"]),
        "true_spend": format_inr(kpis["true_spend_minor"]),
        "net_savings": format_inr(kpis["net_savings_minor"]),
        "savings_rate_pct": kpis["savings_rate_pct"],
        "investments_added": format_inr(kpis["investments_minor"]),
        "top_categories": [
            {"category": c["name"], "spend": format_inr(c["amount_minor"]), "count": c["count"]}
            for c in overview["categories"][:8]
        ],
        "top_merchants": [
            {"merchant": m["merchant"], "spend": format_inr(m["amount_minor"]), "count": m["count"]}
            for m in overview["top_merchants"][:8]
        ],
        "recurring_monthly_total": format_inr(overview["recurring_summary"]["monthly_commitment_minor"]),
    }

    models = resolve_model_tiers(settings, user.model_overrides_json)
    chat_model = models["fast"]
    if not settings.gcp_project_id and gemini is None:
        top_cat = overview["categories"][0]["name"] if overview["categories"] else "N/A"
        answer = (
            f"For {start_date.isoformat()} to {end_date.isoformat()}: "
            f"Inflow was {context['inflow']}, true spend was {context['true_spend']} "
            f"(top category: {top_cat}), investments added were {context['investments_added']}, "
            f"and net worth stands at {context['net_worth']}. "
            "Configure GCP_PROJECT_ID to enable full AI financial analysis."
        )
        return {"answer": answer, "model": "offline-summary", "estimated_cost_usd": 0.0, "tools_used": []}

    engine = db.get_bind()
    assert isinstance(engine, Engine)
    tools_used: list[str] = []
    tools = build_advisor_tools(
        engine=engine,
        user_id=user.id,
        fy_start_month=user.fy_start_month,
        tools_used=tools_used,
    )

    client = gemini or GeminiClient(
        project_id=settings.gcp_project_id,
        location=settings.vertex_location,
    )
    answer, usage = await client.generate_advisor_answer(
        question=question,
        context_summary=context,
        model_id=chat_model,
        tools=tools,
        history=history,
    )
    cost = estimate_cost_usd(chat_model, usage.get("input_tokens", 0), usage.get("output_tokens", 0))
    return {
        "answer": answer,
        "model": chat_model,
        "estimated_cost_usd": cost,
        "tools_used": list(dict.fromkeys(tools_used)),
    }
