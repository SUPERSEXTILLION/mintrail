import asyncio
import json
import logging
import threading
import uuid
from collections import defaultdict
from collections.abc import AsyncIterator, Callable
from datetime import date
from typing import Any

from sqlalchemy import func, or_
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.agents.models import LLMGateway, estimate_cost_usd, resolve_model_tiers
from app.core.config import Settings
from app.core.money import format_inr
from app.models.tables import Account, AiUsageLog, Category, RecurringSeries, Transaction, User
from app.services.accounts import list_accounts_with_summary
from app.services.analytics import (
    _counts_as_inflow,
    _is_paired_internal_transfer,
    get_overview_analytics,
    resolve_date_range,
)

logger = logging.getLogger("mintrail.advisor")


def _parse_optional_date(raw: str | None) -> date | None:
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip()[:10])
    except ValueError:
        return None


def _agui_sse(event: dict[str, Any]) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


def build_advisor_tools(
    *,
    engine: Engine,
    user_id: int,
    fy_start_month: int,
    cash_withdrawal_as_expense: bool = False,
    tools_used: list[str],
    ui_blocks: list[dict[str, Any]] | None = None,
    emit: Callable[[dict[str, Any]], None] | None = None,
) -> list[Any]:
    """Build thread-safe, user-scoped, read-only database tools emitting AG-UI events."""

    def _emit(ev: dict[str, Any]) -> None:
        if emit is not None:
            emit(ev)

    def _add_ui_block(block: dict[str, Any]) -> None:
        if ui_blocks is not None:
            ui_blocks.append(block)
        _emit({"type": "CUSTOM", "name": "agui.component", "value": block})

    def _begin_tool(name: str, args: dict[str, Any]) -> str:
        call_id = f"tc_{uuid.uuid4().hex[:10]}"
        tools_used.append(name)
        _emit({"type": "TOOL_CALL_START", "toolCallId": call_id, "toolCallName": name})
        if args:
            _emit({"type": "TOOL_CALL_ARGS", "toolCallId": call_id, "delta": json.dumps(args)})
        return call_id

    def _end_tool(call_id: str, summary: str) -> None:
        _emit({"type": "TOOL_CALL_END", "toolCallId": call_id})
        _emit({"type": "TOOL_CALL_RESULT", "toolCallId": call_id, "content": summary})

    def get_data_coverage() -> dict:
        """Return earliest and latest transaction dates, total transaction count, and account count."""
        call_id = _begin_tool("get_data_coverage", {})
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
            res = {
                "earliest_transaction_date": min_d.isoformat() if min_d else None,
                "latest_transaction_date": max_d.isoformat() if max_d else None,
                "total_transactions": int(total_txns or 0),
                "active_accounts": acct_count,
                "needs_review_count": needs_review,
            }
        summary = (
            f"{res['total_transactions']} txns "
            f"({res['earliest_transaction_date']}..{res['latest_transaction_date']})"
        )
        _end_tool(call_id, summary)
        return res

    def get_spending_summary(
        date_from: str = "",
        date_to: str = "",
        account_id: int = 0,
    ) -> dict:
        """Get KPIs, top spending categories, and top merchants for a YYYY-MM-DD range (blank = all time)."""
        call_id = _begin_tool(
            "get_spending_summary",
            {"date_from": date_from, "date_to": date_to, "account_id": account_id},
        )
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
                cash_withdrawal_as_expense=cash_withdrawal_as_expense,
            )
            k = ov["kpis"]
            cats_out = ov["categories"][:8]
            total_cat_minor = sum(c["amount_minor"] for c in ov["categories"]) or 1
            res = {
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

            if ov["meta"]["transaction_count"] > 0:
                _add_ui_block(
                    {
                        "kind": "kpi_grid",
                        "title": f"Financial Summary ({s_d.isoformat()} to {e_d.isoformat()})",
                        "items": [
                            {"label": "Net Worth", "value": res["net_worth"], "tone": "highlight"},
                            {"label": "Inflow", "value": res["inflow"], "tone": "positive"},
                            {"label": "True Spend", "value": res["true_spend"], "tone": "negative"},
                            {
                                "label": "Net Savings",
                                "value": res["net_savings"],
                                "sub": f"{k['savings_rate_pct']}% rate",
                                "tone": "positive" if k["net_savings_minor"] >= 0 else "negative",
                            },
                        ],
                    }
                )
            if cats_out:
                _add_ui_block(
                    {
                        "kind": "category_bars",
                        "title": "Top Spend Categories",
                        "subtitle": f"{s_d.isoformat()} to {e_d.isoformat()}",
                        "items": [
                            {
                                "name": c["name"],
                                "amount_minor": c["amount_minor"],
                                "formatted": format_inr(c["amount_minor"]),
                                "pct": round((c["amount_minor"] / total_cat_minor) * 100, 1),
                                "count": c["count"],
                                "color_token": c["color_token"],
                            }
                            for c in cats_out
                        ],
                    }
                )
        _end_tool(call_id, f"Inflow {res['inflow']} | Spend {res['true_spend']}")
        return res

    def get_monthly_breakdown(date_from: str = "", date_to: str = "") -> list[dict]:
        """Get month-by-month inflow, true spend, net savings, and investments (YYYY-MM-DD, blank = all)."""
        call_id = _begin_tool("get_monthly_breakdown", {"date_from": date_from, "date_to": date_to})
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
            chart_points = []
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
                chart_points.append(
                    {
                        "month": ym,
                        "inflow_minor": m["inflow"],
                        "spend_minor": true_spend,
                        "net_minor": m["inflow"] - true_spend,
                    }
                )
            if chart_points:
                _add_ui_block(
                    {
                        "kind": "monthly_chart",
                        "title": "Monthly Cash Flow",
                        "subtitle": f"{chart_points[0]['month']} to {chart_points[-1]['month']}",
                        "points": chart_points,
                    }
                )
        _end_tool(call_id, f"{len(result)} months aggregated")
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
        call_id = _begin_tool(
            "search_transactions",
            {"query": query, "category_name": category_name, "direction": direction, "limit": limit},
        )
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
                    _end_tool(call_id, "0 matching transactions")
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
            txns_out = [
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
            ]
            if txns_out:
                title_parts = [p for p in [query.strip(), category_name.strip()] if p]
                _add_ui_block(
                    {
                        "kind": "transactions_table",
                        "title": (
                            f"Transactions: {' · '.join(title_parts)}"
                            if title_parts
                            else "Top Matching Transactions"
                        ),
                        "subtitle": f"{total_count} matching · Total {format_inr(total_minor)}",
                        "rows": txns_out[:10],
                    }
                )
        _end_tool(call_id, f"{total_count} rows · {format_inr(total_minor)}")
        return {
            "total_matching": total_count,
            "total_amount": format_inr(total_minor),
            "transactions": txns_out,
        }

    def list_accounts() -> dict:
        """List all tracked bank accounts, cards, FDs, RDs, stocks, MFs, EPF, gold, chits, and loans."""
        call_id = _begin_tool("list_accounts", {})
        with Session(engine) as tool_db:
            data = list_accounts_with_summary(tool_db, user_id=user_id)
            s = data["summary"]
            res = {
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
            if res["accounts"]:
                _add_ui_block(
                    {
                        "kind": "accounts_grid",
                        "title": "Accounts & Portfolio Balances",
                        "net_worth": res["summary"]["net_worth"],
                        "accounts": res["accounts"][:10],
                    }
                )
        _end_tool(call_id, f"{len(res['accounts'])} accounts · Net Worth {res['summary']['net_worth']}")
        return res

    def list_recurring_commitments() -> dict:
        """List all auto-detected recurring bills, subscriptions, EMIs, SIPs, and payroll."""
        call_id = _begin_tool("list_recurring_commitments", {})
        with Session(engine) as tool_db:
            cats = {c.id: c.name for c in tool_db.query(Category).filter(Category.user_id == user_id).all()}
            rows = (
                tool_db.query(RecurringSeries)
                .filter(RecurringSeries.user_id == user_id, RecurringSeries.status == "active")
                .order_by(RecurringSeries.typical_amount_minor.desc())
                .all()
            )
            series = [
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
            ]
            if series:
                _add_ui_block(
                    {
                        "kind": "recurring_list",
                        "title": "Recurring Commitments",
                        "subtitle": f"{len(series)} active series",
                        "items": series[:8],
                    }
                )
        _end_tool(call_id, f"{len(series)} active recurring series")
        return {"active_count": len(series), "series": series}

    return [
        get_data_coverage,
        get_spending_summary,
        get_monthly_breakdown,
        search_transactions,
        list_accounts,
        list_recurring_commitments,
    ]


def _build_initial_context(
    *,
    db: Session,
    user_id: int,
    start_date: date,
    end_date: date,
    cash_withdrawal_as_expense: bool = False,
) -> tuple[dict[str, Any], dict[str, Any]]:
    overview = get_overview_analytics(
        db,
        user_id=user_id,
        start_date=start_date,
        end_date=end_date,
        cash_withdrawal_as_expense=cash_withdrawal_as_expense,
    )
    kpis = overview["kpis"]
    min_d, max_d, total_all_txns = (
        db.query(
            func.min(Transaction.txn_date),
            func.max(Transaction.txn_date),
            func.count(Transaction.id),
        )
        .filter(Transaction.user_id == user_id)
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
    return overview, context


async def answer_financial_question(
    *,
    db: Session,
    settings: Settings,
    user: User,
    question: str,
    start_date: date,
    end_date: date,
    history: list[dict[str, str]] | None = None,
    gemini: Any | None = None,
) -> dict:
    overview, context = _build_initial_context(
        db=db,
        user_id=user.id,
        start_date=start_date,
        end_date=end_date,
        cash_withdrawal_as_expense=user.cash_withdrawal_as_expense,
    )
    models = resolve_model_tiers(settings, user.model_overrides_json)
    chat_model = models["fast"]
    gateway = gemini or LLMGateway(settings, overrides=user.model_overrides_json)
    ai_ready = gemini is not None or gateway.can_run_model(chat_model)

    if not ai_ready:
        top_cat = overview["categories"][0]["name"] if overview["categories"] else "N/A"
        answer = (
            f"For {start_date.isoformat()} to {end_date.isoformat()}: "
            f"Inflow was {context['inflow']}, true spend was {context['true_spend']} "
            f"(top category: {top_cat}), investments added were {context['investments_added']}, "
            f"and net worth stands at {context['net_worth']}. "
            "Configure any AI provider (Vertex AI, Gemini API, OpenAI, Anthropic, Ollama, or "
            "OpenAI-compatible gateway) in Settings to enable full tool-driven financial analysis."
        )
        return {
            "answer": answer,
            "model": "offline-summary",
            "estimated_cost_usd": 0.0,
            "tools_used": [],
            "ui_blocks": [],
        }

    engine = db.get_bind()
    assert isinstance(engine, Engine)
    tools_used: list[str] = []
    ui_blocks: list[dict[str, Any]] = []
    tools = build_advisor_tools(
        engine=engine,
        user_id=user.id,
        fy_start_month=user.fy_start_month,
        cash_withdrawal_as_expense=user.cash_withdrawal_as_expense,
        tools_used=tools_used,
        ui_blocks=ui_blocks,
    )

    answer, usage = await gateway.generate_advisor_answer(
        question=question,
        context_summary=context,
        model_id=chat_model,
        tools=tools,
        history=history,
    )
    in_tok = int(usage.get("input_tokens", 0))
    out_tok = int(usage.get("output_tokens", 0))
    cost = estimate_cost_usd(chat_model, in_tok, out_tok)
    if in_tok > 0 or out_tok > 0:
        db.add(
            AiUsageLog(
                user_id=user.id,
                source="advisor_chat",
                model_id=chat_model,
                input_tokens=in_tok,
                output_tokens=out_tok,
                estimated_cost_usd=cost,
            )
        )
        db.commit()
    return {
        "answer": answer,
        "model": chat_model,
        "estimated_cost_usd": cost,
        "tools_used": list(dict.fromkeys(tools_used)),
        "ui_blocks": ui_blocks,
    }


async def stream_advisor_agui(
    *,
    db: Session,
    settings: Settings,
    user: User,
    question: str,
    start_date: date,
    end_date: date,
    history: list[dict[str, str]] | None = None,
    gemini: Any | None = None,
) -> AsyncIterator[str]:
    """Stream AG-UI 1.0 SSE events with live tool calls, generative UI blocks, and real token streaming."""
    thread_id = f"thread_{user.id}"
    run_id = f"run_{uuid.uuid4().hex[:10]}"
    msg_id = f"msg_{uuid.uuid4().hex[:10]}"

    yield _agui_sse({"type": "RUN_STARTED", "threadId": thread_id, "runId": run_id})

    overview, context = _build_initial_context(
        db=db,
        user_id=user.id,
        start_date=start_date,
        end_date=end_date,
        cash_withdrawal_as_expense=user.cash_withdrawal_as_expense,
    )
    models = resolve_model_tiers(settings, user.model_overrides_json)
    chat_model = models["fast"]
    gateway = gemini or LLMGateway(settings, overrides=user.model_overrides_json)
    ai_ready = gemini is not None or gateway.can_run_model(chat_model)

    if not ai_ready:
        top_cat = overview["categories"][0]["name"] if overview["categories"] else "N/A"
        answer = (
            f"For **{start_date.isoformat()}** to **{end_date.isoformat()}**:\n\n"
            f"- **Inflow:** {context['inflow']}\n"
            f"- **True Spend:** {context['true_spend']} (Top category: {top_cat})\n"
            f"- **Net Worth:** {context['net_worth']}\n\n"
            "Configure an AI provider (Vertex AI, Gemini API, OpenAI, Anthropic, Ollama, or "
            "an OpenAI-compatible gateway) in Settings to enable live AI tool queries."
        )
        yield _agui_sse({"type": "TEXT_MESSAGE_START", "messageId": msg_id, "role": "assistant"})
        yield _agui_sse({"type": "TEXT_MESSAGE_CONTENT", "messageId": msg_id, "delta": answer})
        yield _agui_sse({"type": "TEXT_MESSAGE_END", "messageId": msg_id})
        yield _agui_sse({"type": "RUN_FINISHED", "threadId": thread_id, "runId": run_id})
        return

    engine = db.get_bind()
    assert isinstance(engine, Engine)
    loop = asyncio.get_running_loop()
    loop_thread_id = threading.get_ident()
    queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
    tools_used: list[str] = []
    ui_blocks: list[dict[str, Any]] = []
    text_started = False

    def _emit_threadsafe(ev: dict[str, Any]) -> None:
        if threading.get_ident() == loop_thread_id:
            queue.put_nowait(ev)
        else:
            loop.call_soon_threadsafe(queue.put_nowait, ev)

    def _on_token(delta: str) -> None:
        nonlocal text_started
        if not text_started:
            text_started = True
            _emit_threadsafe({"type": "TEXT_MESSAGE_START", "messageId": msg_id, "role": "assistant"})
        _emit_threadsafe({"type": "TEXT_MESSAGE_CONTENT", "messageId": msg_id, "delta": delta})

    tools = build_advisor_tools(
        engine=engine,
        user_id=user.id,
        fy_start_month=user.fy_start_month,
        cash_withdrawal_as_expense=user.cash_withdrawal_as_expense,
        tools_used=tools_used,
        ui_blocks=ui_blocks,
        emit=_emit_threadsafe,
    )

    async def _worker() -> None:
        nonlocal text_started
        try:
            if hasattr(gateway, "stream_advisor_answer"):
                answer, usage = await gateway.stream_advisor_answer(
                    question=question,
                    context_summary=context,
                    model_id=chat_model,
                    tools=tools,
                    history=history,
                    on_token=_on_token,
                )
                if not text_started and answer:
                    _on_token(answer)
            else:
                answer, usage = await gateway.generate_advisor_answer(
                    question=question,
                    context_summary=context,
                    model_id=chat_model,
                    tools=tools,
                    history=history,
                )
                _on_token(answer)

            in_tok = int((usage or {}).get("input_tokens", 0))
            out_tok = int((usage or {}).get("output_tokens", 0))
            if in_tok > 0 or out_tok > 0:
                with Session(engine) as log_db:
                    log_db.add(
                        AiUsageLog(
                            user_id=user.id,
                            source="advisor_chat",
                            model_id=chat_model,
                            input_tokens=in_tok,
                            output_tokens=out_tok,
                            estimated_cost_usd=estimate_cost_usd(chat_model, in_tok, out_tok),
                        )
                    )
                    log_db.commit()

            # Yield once so any cross-thread call_soon_threadsafe emissions flush before terminal frames
            await asyncio.sleep(0)
            if text_started:
                queue.put_nowait({"type": "TEXT_MESSAGE_END", "messageId": msg_id})
            queue.put_nowait({"type": "RUN_FINISHED", "threadId": thread_id, "runId": run_id})
        except Exception as exc:
            logger.exception("AG-UI advisor stream failed")
            queue.put_nowait({"type": "RUN_ERROR", "message": f"AI assistant error: {exc}"})
        finally:
            queue.put_nowait(None)

    worker_task = asyncio.create_task(_worker())
    try:
        while True:
            item = await queue.get()
            if item is None:
                break
            yield _agui_sse(item)
    finally:
        if not worker_task.done():
            worker_task.cancel()
