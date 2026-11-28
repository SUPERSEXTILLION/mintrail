from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.models import resolve_model_tiers
from app.auth.deps import get_current_user, get_db, get_settings
from app.core.config import Settings
from app.models.tables import Account, Category, MerchantRule, StatementImport, Transaction, User
from app.services.audit import record_audit

router = APIRouter(prefix="/api/v1/settings", tags=["settings"])


class SettingsUpdate(BaseModel):
    default_currency: str | None = Field(default=None, max_length=8)
    fy_start_month: int | None = Field(default=None, ge=1, le=12)
    auto_purge_files: bool | None = None
    cash_withdrawal_as_expense: bool | None = None
    models: dict[str, str] | None = None


@router.get("")
def get_user_settings(
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    return {
        "default_currency": user.default_currency,
        "fy_start_month": user.fy_start_month,
        "auto_purge_files": user.auto_purge_files,
        "cash_withdrawal_as_expense": user.cash_withdrawal_as_expense,
        "models": resolve_model_tiers(settings, user.model_overrides_json),
        "vertex_configured": bool(settings.gcp_project_id),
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
    if body.models is not None:
        allowed_keys = {"fast", "vision", "reconciler", "advisor"}
        cleaned = {k: str(v).strip() for k, v in body.models.items() if k in allowed_keys and str(v).strip()}
        user.model_overrides_json = cleaned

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
    total_usd = round(sum(i.estimated_cost_usd for i in imports), 6)
    by_model: dict[str, dict[str, int]] = {}
    for imp in imports:
        for mid, usage in (imp.token_usage_json or {}).items():
            entry = by_model.setdefault(mid, {"input_tokens": 0, "output_tokens": 0})
            entry["input_tokens"] += int(usage.get("input_tokens", 0))
            entry["output_tokens"] += int(usage.get("output_tokens", 0))
    return {
        "total_estimated_cost_usd": total_usd,
        "import_count": len(imports),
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


@router.get("/backup.json")
def export_backup_json(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    accounts = db.query(Account).filter(Account.user_id == user.id).all()
    categories = db.query(Category).filter(Category.user_id == user.id).all()
    rules = db.query(MerchantRule).filter(MerchantRule.user_id == user.id).all()
    txns = db.query(Transaction).filter(Transaction.user_id == user.id).all()
    return {
        "schema_version": 1,
        "accounts": [
            {
                "id": a.id,
                "name": a.name,
                "kind": a.kind,
                "institution": a.institution,
                "account_mask": a.account_mask,
                "current_balance_minor": a.current_balance_minor,
                "metadata": a.metadata_json,
            }
            for a in accounts
        ],
        "categories": [{"id": c.id, "name": c.name, "kind": c.kind} for c in categories],
        "rules": [
            {"pattern": r.pattern, "match_field": r.match_field, "category_id": r.category_id} for r in rules
        ],
        "transactions": [
            {
                "txn_date": t.txn_date.isoformat(),
                "account_id": t.account_id,
                "direction": t.direction,
                "amount_minor": t.amount_minor,
                "txn_type": t.txn_type,
                "merchant_clean": t.merchant_clean,
                "category_id": t.category_id,
            }
            for t in txns
        ],
    }
