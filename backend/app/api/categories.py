from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db
from app.core.security import validate_regex_pattern
from app.models.tables import Account, Category, MerchantRule, Transaction, User
from app.services.audit import record_audit
from app.services.categories import ensure_default_categories, serialize_category
from app.services.rules import apply_single_rule_retroactively, rule_matches_transaction, serialize_rule

router = APIRouter(prefix="/api/v1", tags=["categories"])


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    kind: Literal["expense", "income", "transfer", "investment"] = "expense"
    parent_id: int | None = None
    icon: str = Field(default="tag", max_length=40)
    color_token: str = Field(default="iris", max_length=32)


class RuleCreate(BaseModel):
    match_field: Literal["merchant_clean", "raw_narration", "upi_remark"] = "merchant_clean"
    match_type: Literal["exact", "contains", "regex"] = "contains"
    pattern: str = Field(min_length=1, max_length=160)
    category_id: int | None = None
    txn_type_override: str | None = None
    linked_asset_account_id: int | None = None
    priority: int = Field(default=100, ge=1, le=1000)
    created_from_review: bool = False
    apply_retroactive: bool = True


@router.get("/categories")
def list_categories(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    cats = ensure_default_categories(db, user_id=user.id)
    cats.sort(key=lambda c: (c.kind, c.name))
    return {"items": [serialize_category(c) for c in cats]}


@router.post("/categories", status_code=201)
def create_category(
    body: CategoryCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if body.parent_id is not None:
        parent = (
            db.query(Category)
            .filter(Category.id == body.parent_id, Category.user_id == user.id)
            .one_or_none()
        )
        if parent is None:
            raise HTTPException(status_code=404, detail="Parent category not found")

    cat = Category(
        user_id=user.id,
        parent_id=body.parent_id,
        name=body.name.strip(),
        kind=body.kind,
        icon=body.icon.strip(),
        color_token=body.color_token.strip(),
        is_system=False,
    )
    db.add(cat)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Category with this name already exists") from exc

    record_audit(
        db,
        user_id=user.id,
        action="category.create",
        resource_type="category",
        resource_id=str(cat.id),
        meta={"name": cat.name, "kind": cat.kind},
    )
    db.commit()
    return serialize_category(cat)


@router.get("/rules")
def list_rules(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rules = (
        db.query(MerchantRule)
        .filter(MerchantRule.user_id == user.id)
        .order_by(MerchantRule.priority.asc(), MerchantRule.id.asc())
        .all()
    )
    return {"items": [serialize_rule(r) for r in rules]}


class RulePreviewRequest(BaseModel):
    match_field: Literal["merchant_clean", "raw_narration", "upi_remark"] = "merchant_clean"
    match_type: Literal["exact", "contains", "regex"] = "contains"
    pattern: str = Field(min_length=1, max_length=160)


@router.post("/rules/preview")
def preview_rule(
    body: RulePreviewRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Dry-run a rule against the user's ledger before saving it."""
    pattern = body.pattern.strip()
    if body.match_type == "regex":
        try:
            validate_regex_pattern(pattern)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    probe = MerchantRule(
        user_id=user.id,
        match_field=body.match_field,
        match_type=body.match_type,
        pattern=pattern,
    )
    txns = db.query(Transaction).filter(Transaction.user_id == user.id).all()
    matched = [t for t in txns if rule_matches_transaction(probe, t)]
    samples = list(dict.fromkeys(t.merchant_clean or t.raw_narration[:40] for t in matched))[:5]
    return {"matched_count": len(matched), "sample_merchants": samples}


@router.post("/rules", status_code=201)
def create_rule(
    body: RuleCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    pattern = body.pattern.strip()
    if body.match_type == "regex":
        try:
            validate_regex_pattern(pattern)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    if body.category_id is not None:
        cat = (
            db.query(Category)
            .filter(Category.id == body.category_id, Category.user_id == user.id)
            .one_or_none()
        )
        if cat is None:
            raise HTTPException(status_code=404, detail="Category not found")

    if body.linked_asset_account_id is not None:
        acct = (
            db.query(Account)
            .filter(Account.id == body.linked_asset_account_id, Account.user_id == user.id)
            .one_or_none()
        )
        if acct is None:
            raise HTTPException(status_code=404, detail="Linked asset account not found")

    rule = MerchantRule(
        user_id=user.id,
        match_field=body.match_field,
        match_type=body.match_type,
        pattern=pattern,
        category_id=body.category_id,
        txn_type_override=body.txn_type_override,
        linked_asset_account_id=body.linked_asset_account_id,
        priority=body.priority,
        created_from_review=body.created_from_review,
    )
    db.add(rule)
    db.flush()

    updated = 0
    if body.apply_retroactive:
        updated = apply_single_rule_retroactively(db, user_id=user.id, rule=rule)

    record_audit(
        db,
        user_id=user.id,
        action="rule.create",
        resource_type="merchant_rule",
        resource_id=str(rule.id),
        meta={"pattern": rule.pattern, "updated_transactions": updated},
    )
    db.commit()
    out = serialize_rule(rule)
    out["updated_transactions"] = updated
    return out


@router.delete("/rules/{rule_id}")
def delete_rule(
    rule_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rule = (
        db.query(MerchantRule)
        .filter(MerchantRule.id == rule_id, MerchantRule.user_id == user.id)
        .one_or_none()
    )
    if rule is None:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    record_audit(
        db,
        user_id=user.id,
        action="rule.delete",
        resource_type="merchant_rule",
        resource_id=str(rule_id),
    )
    db.commit()
    return {"ok": True}
