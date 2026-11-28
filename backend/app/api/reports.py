import csv
import io
from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db
from app.core.money import format_minor
from app.core.security import neutralize_csv_cell
from app.models.tables import Category, PortfolioValuation, Transaction, User
from app.services.accounts import list_accounts_with_summary
from app.services.analytics import (
    _counts_as_inflow,
    _is_paired_internal_transfer,
    resolve_date_range,
)
from app.services.fx import convert_minor, get_usd_rates

router = APIRouter(prefix="/api/v1/reports", tags=["reports"])


def _month_keys_between(start_d: date, end_d: date) -> list[str]:
    keys: list[str] = []
    cur = date(start_d.year, start_d.month, 1)
    end_m = date(end_d.year, end_d.month, 1)
    while cur <= end_m:
        keys.append(cur.strftime("%Y-%m"))
        cur = date(cur.year + 1, 1, 1) if cur.month == 12 else date(cur.year, cur.month + 1, 1)
    return keys


@router.get("/summary")
def get_reports_summary(
    range: str | None = Query(default="1Y"),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Unified Reports payload: Cashflow Sankey, Net Worth trajectory, Money In/Out, P&L & Balance Sheet."""
    start_d, end_d, label = resolve_date_range(
        preset=range,
        date_from=date_from,
        date_to=date_to,
        fy_start_month=user.fy_start_month,
        db=db,
        user_id=user.id,
    )

    cats = {c.id: c for c in db.query(Category).filter(Category.user_id == user.id).all()}
    txns = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user.id,
            Transaction.txn_date >= start_d,
            Transaction.txn_date <= end_d,
        )
        .order_by(Transaction.txn_date.asc(), Transaction.id.asc())
        .all()
    )

    include_cash = bool(user.cash_withdrawal_as_expense)

    # 1. Income sources, expense categories + sub-merchants, debt repayments, and monthly Money In / Out
    base_cur = (user.default_currency or "INR").strip().upper()
    usd_rates, _ = get_usd_rates(db)
    acct_data = list_accounts_with_summary(db, user_id=user.id, base_currency=base_cur)
    summary = acct_data["summary"]
    liab_ids = {a["id"] for a in acct_data["items"] if a["is_liability"]}
    acct_currency_map = {a["id"]: a["currency"] for a in acct_data["items"]}

    inflow_by_source: dict[str, int] = defaultdict(int)
    expense_by_cat: dict[str, dict] = {}
    merchants_by_cat: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    monthly_map: dict[str, dict[str, int]] = defaultdict(
        lambda: {"inflow_minor": 0, "outflow_minor": 0, "investment_minor": 0, "debt_repaid_minor": 0}
    )

    total_inflow = 0
    gross_expense = 0
    total_refunds = 0
    total_investments = 0

    for t in txns:
        ym = t.txn_date.strftime("%Y-%m")
        amt = convert_minor(
            t.amount_minor,
            acct_currency_map.get(t.account_id, base_cur),
            base_cur,
            usd_rates,
        )
        cat = cats.get(t.category_id) if t.category_id else None
        cat_lower = (cat.name if cat else "").lower()
        # Track monthly debt/EMI paydown even on paired transfers to liability accounts
        if (
            t.direction == "debit"
            and (
                t.linked_asset_account_id in liab_ids
                or any(k in cat_lower for k in ("loan", "emi", "mortgage", "debt"))
            )
            or t.direction == "credit"
            and t.account_id in liab_ids
        ):
            monthly_map[ym]["debt_repaid_minor"] += amt

        if _is_paired_internal_transfer(t):
            continue
        if _counts_as_inflow(t):
            total_inflow += amt
            monthly_map[ym]["inflow_minor"] += amt
            src_name = cat.name if cat else "Uncategorized Inflow"
            inflow_by_source[src_name] += amt
        elif t.txn_type == "expense" or (include_cash and t.txn_type == "cash_withdrawal"):
            gross_expense += amt
            monthly_map[ym]["outflow_minor"] += amt
            c_name = cat.name if cat else "Uncategorized"
            c_color = cat.color_token if cat else "med"
            entry = expense_by_cat.setdefault(
                c_name, {"name": c_name, "color_token": c_color, "amount_minor": 0, "count": 0}
            )
            entry["amount_minor"] += amt
            entry["count"] += 1
            m_name = (t.enrichment_title or t.merchant_clean or "Other").strip()[:36]
            merchants_by_cat[c_name][m_name] += amt
        elif t.txn_type == "refund":
            total_refunds += amt
            monthly_map[ym]["outflow_minor"] = max(0, monthly_map[ym]["outflow_minor"] - amt)
            c_name = cat.name if cat else "Uncategorized"
            if c_name in expense_by_cat:
                expense_by_cat[c_name]["amount_minor"] = max(0, expense_by_cat[c_name]["amount_minor"] - amt)
        elif t.txn_type == "investment_flow":
            total_investments += amt
            monthly_map[ym]["investment_minor"] += amt

    true_spend = max(0, gross_expense - total_refunds)
    net_savings = total_inflow - true_spend
    surplus = max(0, net_savings - total_investments) if net_savings > 0 else 0
    savings_rate_pct = round((net_savings / total_inflow) * 100.0, 1) if total_inflow > 0 else 0.0

    # Build 4-column Sankey payload
    sorted_inflows = sorted(inflow_by_source.items(), key=lambda kv: kv[1], reverse=True)
    top_inflows = [{"name": k, "amount_minor": v} for k, v in sorted_inflows[:6] if v > 0]
    other_inflow = sum(v for _, v in sorted_inflows[6:])
    if other_inflow > 0:
        top_inflows.append({"name": "Other Income", "amount_minor": other_inflow})

    sorted_cats = sorted(
        [c for c in expense_by_cat.values() if c["amount_minor"] > 0],
        key=lambda x: x["amount_minor"],
        reverse=True,
    )
    top_cats = sorted_cats[:7]
    other_spend = sum(c["amount_minor"] for c in sorted_cats[7:])
    if other_spend > 0:
        top_cats.append(
            {"name": "Other Expenses", "color_token": "med", "amount_minor": other_spend, "count": 0}
        )

    # Attach top 2 sub-merchants for the top 4 expense categories (Col 4 right-side drilldown)
    cat_children: list[dict] = []
    for cat_entry in top_cats[:4]:
        cname = cat_entry["name"]
        subs = sorted(merchants_by_cat.get(cname, {}).items(), key=lambda kv: kv[1], reverse=True)[:2]
        for m_name, m_amt in subs:
            if m_amt > 0:
                cat_children.append(
                    {
                        "parent": cname,
                        "name": m_name,
                        "amount_minor": m_amt,
                        "color_token": cat_entry["color_token"],
                    }
                )

    sankey = {
        "inflows": top_inflows,
        "total_inflow_minor": total_inflow,
        "total_spend_minor": true_spend,
        "investments_minor": total_investments,
        "surplus_minor": surplus,
        "net_savings_minor": net_savings,
        "categories": top_cats,
        "sub_items": cat_children,
    }

    # 2. Money In / Money Out monthly series (contiguous months across range)
    months = _month_keys_between(start_d, end_d)
    if len(months) > 24:
        months = months[-24:]
    money_in_out = []
    for ym in months:
        m = monthly_map[ym]
        net = m["inflow_minor"] - m["outflow_minor"]
        sr = round((net / m["inflow_minor"]) * 100.0, 1) if m["inflow_minor"] > 0 else 0.0
        money_in_out.append(
            {
                "month": ym,
                "inflow_minor": m["inflow_minor"],
                "outflow_minor": m["outflow_minor"],
                "investment_minor": m["investment_minor"],
                "net_minor": net,
                "savings_rate_pct": sr,
            }
        )

    # 3. Net Worth historical trajectory (back-cast assets + decreasing debt paydown from present)
    curr_assets = summary["total_assets_minor"]
    curr_liab = summary["total_liabilities_minor"]

    # Check if user has multi-month PortfolioValuation snapshots
    val_rows = (
        db.query(PortfolioValuation)
        .filter(PortfolioValuation.user_id == user.id)
        .order_by(PortfolioValuation.as_of_date.asc())
        .all()
    )

    # Back-cast monthly asset & liability trajectories from present using cashflow & debt repayments
    net_worth_series: list[dict] = []
    if months:
        running_assets = curr_assets
        running_liab = curr_liab
        reversed_pts: list[dict] = []
        for idx, ym in enumerate(reversed(months)):
            reversed_pts.append(
                {
                    "month": ym,
                    "assets_minor": max(0, running_assets),
                    "liabilities_minor": max(0, running_liab),
                    "net_worth_minor": running_assets - running_liab,
                }
            )
            if idx < len(months) - 1:
                m = monthly_map[ym]
                delta = m["inflow_minor"] - m["outflow_minor"]
                running_assets = max(0, running_assets - delta)
                # Going backward in time: debt was higher before this month's EMI/loan repayments
                running_liab = max(0, running_liab + m["debt_repaid_minor"])
        net_worth_series = list(reversed(reversed_pts))

        # Overlay exact valuation snapshots on months where full multi-account snapshots exist
        if val_rows:
            val_by_month: dict[str, dict[int, int]] = defaultdict(dict)
            for v in val_rows:
                val_by_month[v.as_of_date.strftime("%Y-%m")][v.account_id] = convert_minor(
                    v.value_minor,
                    acct_currency_map.get(v.account_id, base_cur),
                    base_cur,
                    usd_rates,
                )
            total_accts = max(1, len(acct_data["items"]))
            for pt in net_worth_series:
                snaps = val_by_month.get(pt["month"])
                if snaps and len(snaps) >= total_accts:
                    a_sum = sum(val for aid, val in snaps.items() if aid not in liab_ids)
                    l_sum = sum(val for aid, val in snaps.items() if aid in liab_ids)
                    pt["assets_minor"] = a_sum
                    pt["liabilities_minor"] = l_sum
                    pt["net_worth_minor"] = a_sum - l_sum

    nw_start = net_worth_series[0]["net_worth_minor"] if net_worth_series else summary["net_worth_minor"]
    nw_end = net_worth_series[-1]["net_worth_minor"] if net_worth_series else summary["net_worth_minor"]
    nw_change = nw_end - nw_start
    nw_change_pct = round((nw_change / abs(nw_start)) * 100.0, 1) if nw_start != 0 else 0.0

    return {
        "range": {"label": label, "from": start_d.isoformat(), "to": end_d.isoformat()},
        "sankey": sankey,
        "money_in_out": money_in_out,
        "net_worth": {
            "current_minor": nw_end,
            "change_minor": nw_change,
            "change_pct": nw_change_pct,
            "series": net_worth_series,
        },
        "income_statement": {
            "inflow_minor": total_inflow,
            "true_spend_minor": true_spend,
            "refunds_minor": total_refunds,
            "investments_minor": total_investments,
            "net_savings_minor": net_savings,
            "savings_rate_pct": savings_rate_pct,
            "income_rows": [{"name": k, "amount_minor": v} for k, v in sorted_inflows],
            "expense_rows": sorted_cats,
        },
        "balance_sheet": {
            "summary": summary,
            "assets": [a for a in acct_data["items"] if not a["is_liability"]],
            "liabilities": [a for a in acct_data["items"] if a["is_liability"]],
        },
    }


@router.get("/financial-statement.csv")
def export_financial_statement_csv(
    range: str | None = Query(default="1Y"),
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Download executive Income Statement + Balance Sheet CSV report."""
    report = get_reports_summary(range=range, date_from=date_from, date_to=date_to, user=user, db=db)

    def _stream():
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Mintrail Financial Statement Report", report["range"]["from"], report["range"]["to"]])
        w.writerow([])
        w.writerow(["SECTION", "LINE ITEM", "AMOUNT"])
        inc = report["income_statement"]
        w.writerow(["INCOME STATEMENT", "Total Inflow", format_minor(inc["inflow_minor"])])
        for row in inc["income_rows"]:
            w.writerow(
                ["  Income Source", neutralize_csv_cell(row["name"]), format_minor(row["amount_minor"])]
            )
        w.writerow(["INCOME STATEMENT", "Total True Spend", format_minor(inc["true_spend_minor"])])
        for row in inc["expense_rows"]:
            w.writerow(
                ["  Expense Category", neutralize_csv_cell(row["name"]), format_minor(row["amount_minor"])]
            )
        w.writerow(["INCOME STATEMENT", "Investments Added", format_minor(inc["investments_minor"])])
        w.writerow(["INCOME STATEMENT", "Net Savings", format_minor(inc["net_savings_minor"])])
        w.writerow(["INCOME STATEMENT", "Savings Rate (%)", f"{inc['savings_rate_pct']}%"])
        w.writerow([])
        bs = report["balance_sheet"]
        w.writerow(["BALANCE SHEET", "Total Assets", format_minor(bs["summary"]["total_assets_minor"])])
        for a in bs["assets"]:
            w.writerow(
                [
                    "  Asset",
                    neutralize_csv_cell(f"{a['name']} ({a['kind']}, {a['currency']})"),
                    format_minor(a.get("converted_balance_minor", a["current_balance_minor"])),
                ]
            )
        w.writerow(
            ["BALANCE SHEET", "Total Liabilities", format_minor(bs["summary"]["total_liabilities_minor"])]
        )
        for a in bs["liabilities"]:
            w.writerow(
                [
                    "  Liability",
                    neutralize_csv_cell(f"{a['name']} ({a['kind']}, {a['currency']})"),
                    format_minor(a.get("converted_balance_minor", a["current_balance_minor"])),
                ]
            )
        w.writerow(["BALANCE SHEET", "Net Worth", format_minor(bs["summary"]["net_worth_minor"])])
        yield buf.getvalue()

    return StreamingResponse(
        _stream(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="mintrail-financial-report.csv"'},
    )
