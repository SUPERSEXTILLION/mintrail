import calendar
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db
from app.models.tables import Account, Budget, Category, FinancialGoal, Transaction, User
from app.services.accounts import list_accounts_with_summary
from app.services.analytics import _counts_as_inflow, _is_paired_internal_transfer
from app.services.audit import record_audit
from app.services.fx import convert_minor, get_usd_rates

router = APIRouter(prefix="/api/v1/plan", tags=["plan"])


class BudgetUpsert(BaseModel):
    category_id: int
    monthly_limit_minor: int = Field(gt=0)
    alert_threshold_pct: int = Field(default=80, ge=10, le=100)
    notes: str = Field(default="", max_length=400)


class GoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    icon: str = Field(default="target", max_length=40)
    target_minor: int = Field(gt=0)
    current_minor: int = Field(default=0, ge=0)
    monthly_contribution_minor: int = Field(default=0, ge=0)
    target_date: date | None = None
    linked_account_id: int | None = None
    notes: str = Field(default="", max_length=400)


class GoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    target_minor: int | None = Field(default=None, gt=0)
    current_minor: int | None = Field(default=None, ge=0)
    monthly_contribution_minor: int | None = Field(default=None, ge=0)
    target_date: date | None = None
    linked_account_id: int | None = None
    status: str | None = Field(default=None, max_length=24)
    notes: str | None = Field(default=None, max_length=400)


@router.get("/overview")
def get_plan_overview(
    month: str | None = Query(default=None, description="YYYY-MM month for budget tracking"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return monthly category budgets with live pace, wealth goals, and FIRE simulator baseline."""
    today = date.today()
    if month and len(month) >= 7:
        try:
            year = int(month[:4])
            mon = int(month[5:7])
            m_start = date(year, mon, 1)
        except ValueError:
            m_start = date(today.year, today.month, 1)
    else:
        m_start = date(today.year, today.month, 1)

    days_in_month = calendar.monthrange(m_start.year, m_start.month)[1]
    m_end = date(m_start.year, m_start.month, days_in_month)
    days_elapsed = (
        max(1, min(days_in_month, today.day))
        if (m_start.year == today.year and m_start.month == today.month)
        else days_in_month
    )

    cats = {c.id: c for c in db.query(Category).filter(Category.user_id == user.id).all()}
    accts = {a.id: a for a in db.query(Account).filter(Account.user_id == user.id).all()}
    base_cur = (user.default_currency or "INR").strip().upper()
    usd_rates, _ = get_usd_rates(db)

    def _to_base(amount_minor: int, account_id: int | None) -> int:
        acct = accts.get(account_id) if account_id else None
        cur = acct.currency if acct else base_cur
        return convert_minor(amount_minor, cur, base_cur, usd_rates)

    # Live spend by category in the selected month
    month_txns = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user.id,
            Transaction.txn_date >= m_start,
            Transaction.txn_date <= m_end,
        )
        .all()
    )
    spent_by_cat: dict[int, int] = {}
    include_cash = bool(user.cash_withdrawal_as_expense)
    for t in month_txns:
        if _is_paired_internal_transfer(t) or t.category_id is None:
            continue
        amt = _to_base(t.amount_minor, t.account_id)
        if t.txn_type == "expense" or (include_cash and t.txn_type == "cash_withdrawal"):
            spent_by_cat[t.category_id] = spent_by_cat.get(t.category_id, 0) + amt
        elif t.txn_type == "refund":
            spent_by_cat[t.category_id] = max(0, spent_by_cat.get(t.category_id, 0) - amt)

    budgets = db.query(Budget).filter(Budget.user_id == user.id).order_by(Budget.id.asc()).all()
    budget_items = []
    total_budgeted = 0
    total_budget_spent = 0
    for b in budgets:
        cat = cats.get(b.category_id)
        spent = spent_by_cat.get(b.category_id, 0)
        total_budgeted += b.monthly_limit_minor
        total_budget_spent += spent
        pct = round((spent / b.monthly_limit_minor) * 100.0, 1) if b.monthly_limit_minor > 0 else 0.0
        projected = int(round((spent / days_elapsed) * days_in_month)) if spent > 0 else 0
        status = (
            "over" if spent > b.monthly_limit_minor else ("warning" if pct >= b.alert_threshold_pct else "ok")
        )
        budget_items.append(
            {
                "id": b.id,
                "category_id": b.category_id,
                "category_name": cat.name if cat else "Category",
                "color_token": cat.color_token if cat else "iris",
                "monthly_limit_minor": b.monthly_limit_minor,
                "spent_minor": spent,
                "remaining_minor": b.monthly_limit_minor - spent,
                "projected_minor": projected,
                "pct_used": pct,
                "alert_threshold_pct": b.alert_threshold_pct,
                "status": status,
                "notes": b.notes,
            }
        )

    # Financial goals
    goals = (
        db.query(FinancialGoal)
        .filter(FinancialGoal.user_id == user.id)
        .order_by(FinancialGoal.id.asc())
        .all()
    )
    goal_items = []
    for g in goals:
        linked = accts.get(g.linked_account_id) if g.linked_account_id else None
        curr = (
            convert_minor(linked.current_balance_minor, linked.currency, base_cur, usd_rates)
            if linked is not None
            else g.current_minor
        )
        pct = min(100.0, round((curr / g.target_minor) * 100.0, 1)) if g.target_minor > 0 else 0.0
        remaining = max(0, g.target_minor - curr)
        months_rem: int | None = None
        req_monthly: int | None = None
        if g.target_date:
            delta_days = max(0, (g.target_date - today).days)
            months_rem = max(1, (delta_days + 29) // 30)
            req_monthly = remaining // months_rem if remaining > 0 else 0
        goal_items.append(
            {
                "id": g.id,
                "name": g.name,
                "icon": g.icon,
                "target_minor": g.target_minor,
                "current_minor": curr,
                "remaining_minor": remaining,
                "monthly_contribution_minor": g.monthly_contribution_minor,
                "required_monthly_minor": req_monthly,
                "months_remaining": months_rem,
                "target_date": g.target_date.isoformat() if g.target_date else None,
                "linked_account_id": g.linked_account_id,
                "linked_account_name": linked.name if linked else None,
                "pct_complete": pct,
                "status": "completed" if curr >= g.target_minor else g.status,
                "notes": g.notes,
            }
        )

    # FIRE & Wealth Projection Baseline (last 6 months average cashflow + current Net Worth)
    six_mo_start = today - timedelta(days=180)
    recent_txns = (
        db.query(Transaction)
        .filter(Transaction.user_id == user.id, Transaction.txn_date >= six_mo_start)
        .all()
    )
    active_months = {t.txn_date.strftime("%Y-%m") for t in recent_txns}
    denom_months = max(1, len(active_months))
    inflow_6m = 0
    spend_6m = 0
    for t in recent_txns:
        if _is_paired_internal_transfer(t):
            continue
        amt = _to_base(t.amount_minor, t.account_id)
        if _counts_as_inflow(t):
            inflow_6m += amt
        elif t.txn_type == "expense" or (include_cash and t.txn_type == "cash_withdrawal"):
            spend_6m += amt
        elif t.txn_type == "refund":
            spend_6m = max(0, spend_6m - amt)

    avg_monthly_inflow = inflow_6m // denom_months
    avg_monthly_spend = spend_6m // denom_months
    avg_monthly_savings = max(0, avg_monthly_inflow - avg_monthly_spend)
    annual_spend = avg_monthly_spend * 12

    acct_summary = list_accounts_with_summary(db, user_id=user.id)["summary"]
    current_net_worth = acct_summary["net_worth_minor"]
    fire_target_25x = annual_spend * 25

    return {
        "month": m_start.strftime("%Y-%m"),
        "days_elapsed": days_elapsed,
        "days_in_month": days_in_month,
        "budget_summary": {
            "total_budgeted_minor": total_budgeted,
            "total_spent_minor": total_budget_spent,
            "remaining_minor": total_budgeted - total_budget_spent,
            "over_budget_count": sum(1 for b in budget_items if b["status"] == "over"),
        },
        "budgets": budget_items,
        "goals": goal_items,
        "fire_baseline": {
            "current_net_worth_minor": current_net_worth,
            "avg_monthly_inflow_minor": avg_monthly_inflow,
            "avg_monthly_spend_minor": avg_monthly_spend,
            "avg_monthly_savings_minor": avg_monthly_savings,
            "annual_spend_minor": annual_spend,
            "fire_target_25x_minor": fire_target_25x,
        },
    }


@router.post("/budgets", status_code=201)
def upsert_budget(
    body: BudgetUpsert,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    cat = (
        db.query(Category).filter(Category.id == body.category_id, Category.user_id == user.id).one_or_none()
    )
    if cat is None:
        raise HTTPException(status_code=404, detail="Category not found")

    existing = db.query(Budget).filter(Budget.user_id == user.id, Budget.category_id == cat.id).one_or_none()
    if existing is None:
        existing = Budget(
            user_id=user.id,
            category_id=cat.id,
            monthly_limit_minor=body.monthly_limit_minor,
            alert_threshold_pct=body.alert_threshold_pct,
            notes=body.notes.strip(),
        )
        db.add(existing)
    else:
        existing.monthly_limit_minor = body.monthly_limit_minor
        existing.alert_threshold_pct = body.alert_threshold_pct
        existing.notes = body.notes.strip()

    db.flush()
    record_audit(
        db,
        user_id=user.id,
        action="plan.budget_upsert",
        resource_type="budget",
        resource_id=str(existing.id),
        meta={"category_id": cat.id, "monthly_limit_minor": existing.monthly_limit_minor},
    )
    db.commit()
    return {
        "id": existing.id,
        "category_id": existing.category_id,
        "monthly_limit_minor": existing.monthly_limit_minor,
        "alert_threshold_pct": existing.alert_threshold_pct,
    }


@router.delete("/budgets/{budget_id}")
def delete_budget(
    budget_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    b = db.query(Budget).filter(Budget.id == budget_id, Budget.user_id == user.id).one_or_none()
    if b is None:
        raise HTTPException(status_code=404, detail="Budget not found")
    db.delete(b)
    record_audit(
        db, user_id=user.id, action="plan.budget_delete", resource_type="budget", resource_id=str(budget_id)
    )
    db.commit()
    return {"ok": True}


@router.post("/goals", status_code=201)
def create_goal(
    body: GoalCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if body.linked_account_id is not None:
        acct = (
            db.query(Account)
            .filter(Account.id == body.linked_account_id, Account.user_id == user.id)
            .one_or_none()
        )
        if acct is None:
            raise HTTPException(status_code=404, detail="Linked account not found")

    g = FinancialGoal(
        user_id=user.id,
        name=body.name.strip(),
        icon=body.icon.strip() or "target",
        target_minor=body.target_minor,
        current_minor=body.current_minor,
        monthly_contribution_minor=body.monthly_contribution_minor,
        target_date=body.target_date,
        linked_account_id=body.linked_account_id,
        notes=body.notes.strip(),
    )
    db.add(g)
    db.flush()
    record_audit(
        db,
        user_id=user.id,
        action="plan.goal_create",
        resource_type="financial_goal",
        resource_id=str(g.id),
        meta={"name": g.name, "target_minor": g.target_minor},
    )
    db.commit()
    return {"id": g.id, "name": g.name, "target_minor": g.target_minor}


@router.patch("/goals/{goal_id}")
def update_goal(
    goal_id: int,
    body: GoalUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    g = (
        db.query(FinancialGoal)
        .filter(FinancialGoal.id == goal_id, FinancialGoal.user_id == user.id)
        .one_or_none()
    )
    if g is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    if body.linked_account_id is not None:
        acct = (
            db.query(Account)
            .filter(Account.id == body.linked_account_id, Account.user_id == user.id)
            .one_or_none()
        )
        if acct is None:
            raise HTTPException(status_code=404, detail="Linked account not found")
        g.linked_account_id = acct.id
    if body.name is not None:
        g.name = body.name.strip()
    if body.target_minor is not None:
        g.target_minor = body.target_minor
    if body.current_minor is not None:
        g.current_minor = body.current_minor
    if body.monthly_contribution_minor is not None:
        g.monthly_contribution_minor = body.monthly_contribution_minor
    if body.target_date is not None:
        g.target_date = body.target_date
    if body.status is not None:
        g.status = body.status.strip()
    if body.notes is not None:
        g.notes = body.notes.strip()

    record_audit(
        db, user_id=user.id, action="plan.goal_update", resource_type="financial_goal", resource_id=str(g.id)
    )
    db.commit()
    return {"id": g.id, "name": g.name, "current_minor": g.current_minor, "target_minor": g.target_minor}


@router.delete("/goals/{goal_id}")
def delete_goal(
    goal_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    g = (
        db.query(FinancialGoal)
        .filter(FinancialGoal.id == goal_id, FinancialGoal.user_id == user.id)
        .one_or_none()
    )
    if g is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    db.delete(g)
    record_audit(
        db,
        user_id=user.id,
        action="plan.goal_delete",
        resource_type="financial_goal",
        resource_id=str(goal_id),
    )
    db.commit()
    return {"ok": True}
