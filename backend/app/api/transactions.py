import csv
import io
import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db
from app.core.money import format_minor
from app.core.security import neutralize_csv_cell
from app.models.tables import Account, Category, RecurringSeries, Transaction, User
from app.services.audit import record_audit

router = APIRouter(prefix="/api/v1", tags=["transactions"])


class TransactionCreate(BaseModel):
    account_id: int
    txn_date: date
    direction: Literal["debit", "credit"] = "debit"
    amount_minor: int = Field(gt=0)
    txn_type: (
        Literal["expense", "income", "transfer", "investment_flow", "refund", "cash_withdrawal"] | None
    ) = None
    merchant_clean: str = Field(min_length=1, max_length=160)
    category_id: int | None = None
    payment_channel: str = Field(default="manual", max_length=24)
    notes: str = Field(default="", max_length=1000)


class TransactionPatch(BaseModel):
    category_id: int | None = None
    txn_type: str | None = None
    merchant_clean: str | None = None
    notes: str | None = None
    needs_review: bool | None = None


class SplitPart(BaseModel):
    category_id: int | None = None
    amount_minor: int = Field(gt=0)
    merchant_clean: str | None = Field(default=None, max_length=160)
    notes: str = Field(default="", max_length=500)


class TransactionSplitRequest(BaseModel):
    splits: list[SplitPart] = Field(min_length=2, max_length=20)


def _serialize_txn(t: Transaction, acct_map: dict[int, str], cat_map: dict[int, dict]) -> dict:
    cat = cat_map.get(t.category_id or -1)
    return {
        "id": t.id,
        "account_id": t.account_id,
        "account_name": acct_map.get(t.account_id, ""),
        "txn_date": t.txn_date.isoformat(),
        "txn_time": t.txn_time,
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
        "category_name": cat["name"] if cat else "Uncategorized",
        "category_color": cat["color_token"] if cat else "med",
        "categorized_by": t.categorized_by,
        "confidence": t.confidence,
        "needs_review": t.needs_review,
        "transfer_group_id": t.transfer_group_id,
        "linked_asset_account_id": t.linked_asset_account_id,
        "notes": t.notes,
    }


def _apply_filters(
    query,
    *,
    date_from: date | None,
    date_to: date | None,
    account_id: int | None,
    category_id: int | None,
    uncategorized: bool | None,
    direction: str | None,
    txn_type: str | None,
    needs_review: bool | None,
    q: str | None,
):
    if date_from:
        query = query.filter(Transaction.txn_date >= date_from)
    if date_to:
        query = query.filter(Transaction.txn_date <= date_to)
    if account_id is not None:
        query = query.filter(Transaction.account_id == account_id)
    if uncategorized:
        query = query.filter(Transaction.category_id.is_(None))
    elif category_id is not None:
        query = query.filter(Transaction.category_id == category_id)
    if direction in {"debit", "credit"}:
        query = query.filter(Transaction.direction == direction)
    if txn_type:
        query = query.filter(Transaction.txn_type == txn_type)
    if needs_review is not None:
        query = query.filter(Transaction.needs_review.is_(needs_review))
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Transaction.merchant_clean.ilike(like),
                Transaction.raw_narration.ilike(like),
                Transaction.upi_remark.ilike(like),
                Transaction.enrichment_title.ilike(like),
                Transaction.utr_ref.ilike(like),
            )
        )
    return query


@router.get("/transactions")
def list_transactions(
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    account_id: int | None = Query(default=None),
    category_id: int | None = Query(default=None),
    uncategorized: bool | None = Query(default=None),
    direction: str | None = Query(default=None),
    txn_type: str | None = Query(default=None),
    needs_review: bool | None = Query(default=None),
    sort_by: str = Query(default="date_desc"),
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    base_query = db.query(Transaction).filter(Transaction.user_id == user.id)
    query = _apply_filters(
        base_query,
        date_from=date_from,
        date_to=date_to,
        account_id=account_id,
        category_id=category_id,
        uncategorized=uncategorized,
        direction=direction,
        txn_type=txn_type,
        needs_review=needs_review,
        q=q,
    )

    total = query.count()
    credit_sum, debit_sum = query.with_entities(
        func.coalesce(
            func.sum(case((Transaction.direction == "credit", Transaction.amount_minor), else_=0)),
            0,
        ),
        func.coalesce(
            func.sum(case((Transaction.direction == "debit", Transaction.amount_minor), else_=0)),
            0,
        ),
    ).one()

    sort_key = (sort_by or "date_desc").strip().lower()
    if sort_key == "date_asc":
        order_clauses = (Transaction.txn_date.asc(), Transaction.txn_time.asc(), Transaction.id.asc())
    elif sort_key == "amount_desc":
        order_clauses = (Transaction.amount_minor.desc(), Transaction.txn_date.desc(), Transaction.id.desc())
    elif sort_key == "amount_asc":
        order_clauses = (Transaction.amount_minor.asc(), Transaction.txn_date.desc(), Transaction.id.desc())
    elif sort_key == "merchant_asc":
        order_clauses = (func.lower(Transaction.merchant_clean).asc(), Transaction.txn_date.desc())
    else:
        # Default: most recent spend / activity on top
        order_clauses = (Transaction.txn_date.desc(), Transaction.txn_time.desc(), Transaction.id.desc())

    rows = query.order_by(*order_clauses).offset(offset).limit(limit).all()

    acct_map = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}
    cat_map = {
        c.id: {"name": c.name, "color_token": c.color_token}
        for c in db.query(Category).filter(Category.user_id == user.id).all()
    }
    credit_minor = int(credit_sum or 0)
    debit_minor = int(debit_sum or 0)
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "summary": {
            "credit_minor": credit_minor,
            "debit_minor": debit_minor,
            "net_minor": credit_minor - debit_minor,
        },
        "items": [_serialize_txn(r, acct_map, cat_map) for r in rows],
    }


@router.post("/transactions", status_code=201)
def create_transaction(
    body: TransactionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    acct = db.query(Account).filter(Account.id == body.account_id, Account.user_id == user.id).one_or_none()
    if acct is None:
        raise HTTPException(status_code=404, detail="Account not found")

    cat_obj: Category | None = None
    if body.category_id is not None:
        cat_obj = (
            db.query(Category)
            .filter(Category.id == body.category_id, Category.user_id == user.id)
            .one_or_none()
        )
        if cat_obj is None:
            raise HTTPException(status_code=404, detail="Category not found")

    txn_type = body.txn_type
    if txn_type is None:
        if cat_obj is not None and cat_obj.kind == "investment":
            txn_type = "investment_flow"
        elif cat_obj is not None and cat_obj.kind == "transfer":
            txn_type = "transfer"
        else:
            txn_type = "income" if body.direction == "credit" else "expense"

    txn = Transaction(
        user_id=user.id,
        account_id=acct.id,
        dedup_key=f"manual:{uuid.uuid4().hex}",
        txn_date=body.txn_date,
        direction=body.direction,
        amount_minor=body.amount_minor,
        txn_type=txn_type,
        raw_narration=body.merchant_clean.strip(),
        merchant_clean=body.merchant_clean.strip(),
        payment_channel=body.payment_channel.strip() or "manual",
        category_id=cat_obj.id if cat_obj else None,
        categorized_by="user",
        confidence=1.0,
        needs_review=False,
        notes=body.notes.strip(),
    )
    db.add(txn)
    db.flush()
    record_audit(
        db,
        user_id=user.id,
        action="transaction.create",
        resource_type="transaction",
        resource_id=str(txn.id),
        meta={"account_id": acct.id, "amount_minor": txn.amount_minor},
    )
    db.commit()

    acct_map = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}
    cat_map = {
        c.id: {"name": c.name, "color_token": c.color_token}
        for c in db.query(Category).filter(Category.user_id == user.id).all()
    }
    return _serialize_txn(txn, acct_map, cat_map)


@router.delete("/transactions/{txn_id}")
def delete_transaction(
    txn_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    txn = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).one_or_none()
    if txn is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    db.delete(txn)
    record_audit(
        db,
        user_id=user.id,
        action="transaction.delete",
        resource_type="transaction",
        resource_id=str(txn_id),
    )
    db.commit()
    return {"ok": True}


@router.post("/transactions/{txn_id}/split")
def split_transaction(
    txn_id: int,
    body: TransactionSplitRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Split a transaction into 2+ category rows while preserving original dedup_key integrity."""
    txn = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).one_or_none()
    if txn is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    total_split = sum(p.amount_minor for p in body.splits)
    if total_split != txn.amount_minor:
        raise HTTPException(
            status_code=400,
            detail=f"Split amounts ({total_split}) must exactly equal original amount ({txn.amount_minor})",
        )

    owned_cats = {c.id: c for c in db.query(Category).filter(Category.user_id == user.id).all()}
    for part in body.splits:
        if part.category_id is not None and part.category_id not in owned_cats:
            raise HTTPException(status_code=404, detail="Category not found")

    # Update original row with first split part (preserving its dedup_key for idempotent re-imports)
    first = body.splits[0]
    txn.amount_minor = first.amount_minor
    txn.category_id = first.category_id
    if first.merchant_clean and first.merchant_clean.strip():
        txn.merchant_clean = first.merchant_clean.strip()
    if first.notes.strip():
        txn.notes = first.notes.strip()
    txn.categorized_by = "user"
    txn.confidence = 1.0
    txn.needs_review = False

    created_rows = [txn]
    for idx, part in enumerate(body.splits[1:], start=1):
        child = Transaction(
            user_id=user.id,
            account_id=txn.account_id,
            import_id=txn.import_id,
            dedup_key=f"{txn.dedup_key[:96]}:split:{idx}:{uuid.uuid4().hex[:6]}",
            txn_date=txn.txn_date,
            value_date=txn.value_date,
            txn_time=txn.txn_time,
            direction=txn.direction,
            amount_minor=part.amount_minor,
            running_balance_minor=None,
            txn_type=txn.txn_type,
            raw_narration=txn.raw_narration,
            merchant_clean=(part.merchant_clean.strip() if part.merchant_clean else txn.merchant_clean),
            enrichment_title=txn.enrichment_title,
            upi_remark=txn.upi_remark,
            payment_channel=txn.payment_channel,
            utr_ref=txn.utr_ref,
            category_id=part.category_id,
            categorized_by="user",
            confidence=1.0,
            needs_review=False,
            notes=part.notes.strip() or f"Split {idx + 1}/{len(body.splits)}",
        )
        db.add(child)
        db.flush()
        created_rows.append(child)

    record_audit(
        db,
        user_id=user.id,
        action="transaction.split",
        resource_type="transaction",
        resource_id=str(txn.id),
        meta={"parts": len(created_rows), "total_minor": total_split},
    )
    db.commit()

    acct_map = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}
    cat_map = {cid: {"name": c.name, "color_token": c.color_token} for cid, c in owned_cats.items()}
    return {"ok": True, "items": [_serialize_txn(r, acct_map, cat_map) for r in created_rows]}


@router.patch("/transactions/{txn_id}")
def update_transaction(
    txn_id: int,
    body: TransactionPatch,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    txn = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).one_or_none()
    if txn is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if body.category_id is not None:
        cat_obj = (
            db.query(Category)
            .filter(Category.id == body.category_id, Category.user_id == user.id)
            .one_or_none()
        )
        if cat_obj is None:
            raise HTTPException(status_code=404, detail="Category not found")
        txn.category_id = cat_obj.id
        txn.categorized_by = "user"
        txn.confidence = 1.0
        txn.needs_review = False
        if body.txn_type is None:
            if cat_obj.kind == "income" and txn.direction == "credit":
                txn.txn_type = "income"
            elif cat_obj.kind == "expense" and txn.direction == "debit":
                txn.txn_type = "expense"
            elif cat_obj.kind == "investment":
                txn.txn_type = "investment_flow"
            elif cat_obj.kind == "transfer":
                txn.txn_type = "transfer"
    if body.txn_type is not None:
        txn.txn_type = body.txn_type
    if body.merchant_clean is not None:
        txn.merchant_clean = body.merchant_clean.strip()
    if body.notes is not None:
        txn.notes = body.notes
    if body.needs_review is not None:
        txn.needs_review = body.needs_review

    record_audit(
        db,
        user_id=user.id,
        action="transaction.update",
        resource_type="transaction",
        resource_id=str(txn.id),
        meta={"category_id": txn.category_id, "txn_type": txn.txn_type},
    )
    db.commit()

    acct_map = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}
    cat_map = {
        c.id: {"name": c.name, "color_token": c.color_token}
        for c in db.query(Category).filter(Category.user_id == user.id).all()
    }
    return _serialize_txn(txn, acct_map, cat_map)


@router.get("/transactions/export.csv")
def export_transactions_csv(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    acct_map = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}
    cat_map = {c.id: c.name for c in db.query(Category).filter(Category.user_id == user.id).all()}

    query = (
        db.query(Transaction)
        .filter(Transaction.user_id == user.id)
        .order_by(Transaction.txn_date.desc(), Transaction.txn_time.desc(), Transaction.id.desc())
    )

    def _csv_stream():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "date",
                "account",
                "direction",
                "amount",
                "txn_type",
                "merchant",
                "enrichment_title",
                "category",
                "upi_remark",
                "utr_ref",
                "notes",
            ]
        )
        yield buf.getvalue()
        buf.seek(0)
        buf.truncate(0)

        for t in query.yield_per(500):
            writer.writerow(
                [
                    t.txn_date.isoformat(),
                    neutralize_csv_cell(acct_map.get(t.account_id, "")),
                    t.direction,
                    format_minor(t.amount_minor),
                    t.txn_type,
                    neutralize_csv_cell(t.merchant_clean),
                    neutralize_csv_cell(t.enrichment_title or ""),
                    neutralize_csv_cell(cat_map.get(t.category_id or -1, "Uncategorized")),
                    neutralize_csv_cell(t.upi_remark),
                    neutralize_csv_cell(t.utr_ref or ""),
                    neutralize_csv_cell(t.notes),
                ]
            )
            yield buf.getvalue()
            buf.seek(0)
            buf.truncate(0)

    return StreamingResponse(
        _csv_stream(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="mintrail-transactions.csv"'},
    )


@router.get("/recurring")
def list_recurring(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rows = (
        db.query(RecurringSeries)
        .filter(RecurringSeries.user_id == user.id)
        .order_by(RecurringSeries.typical_amount_minor.desc())
        .all()
    )
    cat_map = {c.id: c.name for c in db.query(Category).filter(Category.user_id == user.id).all()}
    monthly_total = 0
    items = []
    for r in rows:
        if r.status == "active" and r.direction == "debit":
            if r.cadence == "monthly":
                monthly_total += r.typical_amount_minor
            elif r.cadence == "quarterly":
                monthly_total += r.typical_amount_minor // 3
            elif r.cadence == "yearly":
                monthly_total += r.typical_amount_minor // 12
        items.append(
            {
                "id": r.id,
                "merchant_clean": r.merchant_clean,
                "category_id": r.category_id,
                "category_name": cat_map.get(r.category_id or -1, "Uncategorized"),
                "direction": r.direction,
                "cadence": r.cadence,
                "typical_amount_minor": r.typical_amount_minor,
                "last_amount_minor": r.last_amount_minor,
                "occurrence_count": r.occurrence_count,
                "last_seen_date": r.last_seen_date.isoformat(),
                "next_expected_date": r.next_expected_date.isoformat() if r.next_expected_date else None,
                "price_changed": r.price_changed,
                "status": r.status,
            }
        )
    return {"monthly_commitment_minor": monthly_total, "items": items}
