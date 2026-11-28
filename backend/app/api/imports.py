import asyncio
import contextlib
import hashlib
import json
import logging
from collections import defaultdict

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.agents.ingestion_graph import IngestionDependencies, run_statement_ingestion
from app.auth.deps import get_current_user, get_db, get_settings
from app.core.config import Settings
from app.core.documents import detect_file_format, validate_file_signature
from app.core.security import sanitize_upload_filename
from app.models.tables import Account, Category, MerchantRule, StatementImport, Transaction, User
from app.services.audit import record_audit
from app.services.rules import apply_single_rule_retroactively

logger = logging.getLogger("mintrail.imports")

router = APIRouter(prefix="/api/v1", tags=["imports"])

# In-memory SSE pubsub queues per import_id (single-container Cloud Run max-instances=1)
_IMPORT_QUEUES: dict[int, list[asyncio.Queue]] = defaultdict(list)


def _detach_queue(import_id: int, q: asyncio.Queue) -> None:
    queues = _IMPORT_QUEUES.get(import_id)
    if not queues:
        return
    with contextlib.suppress(ValueError):
        queues.remove(q)
    if not queues:
        _IMPORT_QUEUES.pop(import_id, None)


def _broadcast_event(event: dict) -> None:
    imp_id = event.get("import_id")
    if imp_id is None:
        return
    for q in list(_IMPORT_QUEUES.get(imp_id, [])):
        with contextlib.suppress(asyncio.QueueFull):
            q.put_nowait(event)


def _serialize_import(imp: StatementImport) -> dict:
    return {
        "id": imp.id,
        "account_id": imp.account_id,
        "source_role": imp.source_role,
        "provider": imp.provider,
        "file_name": imp.file_name,
        "file_format": imp.file_format,
        "period_start": imp.period_start.isoformat() if imp.period_start else None,
        "period_end": imp.period_end.isoformat() if imp.period_end else None,
        "opening_balance_minor": imp.opening_balance_minor,
        "closing_balance_minor": imp.closing_balance_minor,
        "balance_verified": imp.balance_verified,
        "balance_delta_minor": imp.balance_delta_minor,
        "status": imp.status,
        "stage": imp.stage,
        "progress_pct": imp.progress_pct,
        "rows_inserted": imp.rows_inserted,
        "rows_skipped_dedup": imp.rows_skipped_dedup,
        "rows_flagged_review": imp.rows_flagged_review,
        "token_usage": imp.token_usage_json or {},
        "estimated_cost_usd": imp.estimated_cost_usd,
        "warnings": imp.warnings_json or [],
        "error_message": imp.error_message,
        "created_at": imp.created_at.isoformat() if imp.created_at else None,
        "completed_at": imp.completed_at.isoformat() if imp.completed_at else None,
    }


@router.get("/imports")
def list_imports(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rows = (
        db.query(StatementImport)
        .filter(StatementImport.user_id == user.id)
        .order_by(StatementImport.created_at.desc(), StatementImport.id.desc())
        .limit(100)
        .all()
    )
    return {"items": [_serialize_import(r) for r in rows]}


@router.post("/imports/upload", status_code=202)
async def upload_statement(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    account_id: int | None = Form(default=None),
    source_role: str = Form(default="canonical_ledger"),
    pdf_password: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if settings.rate_limit_enabled and hasattr(request.app.state, "rate_limiter"):
        request.app.state.rate_limiter.check(
            bucket="imports_upload",
            identifier=f"user:{user.id}",
            limit=15,
            window_seconds=60.0,
        )

    if source_role not in {"canonical_ledger", "enrichment"}:
        raise HTTPException(status_code=400, detail="Invalid source_role")
    if source_role == "canonical_ledger":
        if account_id is None:
            raise HTTPException(status_code=400, detail="account_id is required for bank/card statements")
        acct = db.query(Account).filter(Account.id == account_id, Account.user_id == user.id).one_or_none()
        if acct is None:
            raise HTTPException(status_code=404, detail="Account not found")

    file_name = sanitize_upload_filename(file.filename)
    try:
        file_format = detect_file_format(file_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Bounded chunked read to prevent memory DoS from oversized uploads
    max_bytes = max(1024, settings.max_upload_bytes)
    chunks: list[bytes] = []
    total_read = 0
    while True:
        chunk = await file.read(1024 * 256)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB",
            )
        chunks.append(chunk)
    file_bytes = b"".join(chunks)
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    try:
        validate_file_signature(file_bytes, file_format=file_format)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    imp = StatementImport(
        user_id=user.id,
        account_id=account_id,
        source_role=source_role,
        file_name=file_name,
        file_hash_sha256=hashlib.sha256(file_bytes).hexdigest(),
        file_format=file_format,
        status="queued",
        stage="queued",
        progress_pct=0,
    )
    db.add(imp)
    db.flush()
    record_audit(
        db,
        user_id=user.id,
        action="statement.upload",
        resource_type="statement_import",
        resource_id=str(imp.id),
        meta={"file_name": file_name, "source_role": source_role},
    )
    db.commit()

    deps = IngestionDependencies(
        settings=settings,
        session_factory=request.app.state.session_factory,
        emit_event=_broadcast_event,
    )

    async def _run_job() -> None:
        try:
            await run_statement_ingestion(
                deps=deps,
                user_id=user.id,
                account_id=account_id,
                source_role=source_role,
                file_name=file_name,
                file_bytes=file_bytes,
                pdf_password=pdf_password,
                existing_import_id=imp.id,
            )
        except Exception:
            logger.exception("Statement import #%s (%s) failed", imp.id, file_name)

    background_tasks.add_task(_run_job)
    return _serialize_import(imp)


@router.get("/imports/{import_id}/events")
async def stream_import_events(
    import_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Attach queue BEFORE querying initial DB snapshot so no in-flight transition is missed
    q: asyncio.Queue = asyncio.Queue(maxsize=32)
    _IMPORT_QUEUES[import_id].append(q)

    imp = (
        db.query(StatementImport)
        .filter(StatementImport.id == import_id, StatementImport.user_id == user.id)
        .one_or_none()
    )
    if imp is None:
        _detach_queue(import_id, q)
        raise HTTPException(status_code=404, detail="Import not found")

    initial = {
        "import_id": imp.id,
        "stage": imp.stage,
        "progress_pct": imp.progress_pct,
        "status": imp.status,
    }
    already_terminal = imp.status in {"completed", "completed_with_warnings", "failed"}

    async def _event_gen():
        try:
            yield f"data: {json.dumps(initial)}\n\n"
            if already_terminal:
                return
            while True:
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=20.0)
                except TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                yield f"data: {json.dumps(ev)}\n\n"
                if ev.get("stage") in {"completed", "failed"}:
                    break
        finally:
            _detach_queue(import_id, q)

    return StreamingResponse(_event_gen(), media_type="text/event-stream")


class ResolveReviewRequest(BaseModel):
    merchant_clean: str = Field(min_length=1, max_length=160)
    category_id: int
    txn_type_override: str | None = None
    save_rule: bool = True


class LinkAssetRequest(BaseModel):
    transaction_id: int
    asset_account_id: int | None = None
    approve: bool = True


@router.get("/review-queue")
def get_review_queue(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    pending_txns = (
        db.query(Transaction)
        .filter(Transaction.user_id == user.id, Transaction.needs_review.is_(True))
        .order_by(Transaction.txn_date.desc())
        .all()
    )
    grouped: dict[str, dict] = {}
    for t in pending_txns:
        key = (t.merchant_clean or "Unknown").strip()
        entry = grouped.setdefault(
            key,
            {
                "merchant_clean": key,
                "count": 0,
                "total_amount_minor": 0,
                "sample_remarks": [],
                "sample_dates": [],
                "suggested_category_id": t.category_id,
                "transaction_ids": [],
            },
        )
        entry["count"] += 1
        entry["total_amount_minor"] += t.amount_minor
        entry["transaction_ids"].append(t.id)
        if t.upi_remark and t.upi_remark not in entry["sample_remarks"] and len(entry["sample_remarks"]) < 3:
            entry["sample_remarks"].append(t.upi_remark)
        if len(entry["sample_dates"]) < 3:
            entry["sample_dates"].append(t.txn_date.isoformat())

    suggested_links = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == user.id,
            Transaction.suggested_asset_account_id.isnot(None),
            Transaction.linked_asset_account_id.is_(None),
        )
        .order_by(Transaction.txn_date.desc())
        .limit(50)
        .all()
    )
    accts = {a.id: a.name for a in db.query(Account).filter(Account.user_id == user.id).all()}

    return {
        "merchant_groups": sorted(grouped.values(), key=lambda x: x["total_amount_minor"], reverse=True),
        "suggested_asset_links": [
            {
                "transaction_id": t.id,
                "txn_date": t.txn_date.isoformat(),
                "merchant_clean": t.merchant_clean,
                "raw_narration": t.raw_narration,
                "amount_minor": t.amount_minor,
                "direction": t.direction,
                "suggested_asset_account_id": t.suggested_asset_account_id,
                "suggested_asset_name": accts.get(t.suggested_asset_account_id or -1, ""),
            }
            for t in suggested_links
        ],
    }


@router.post("/review-queue/resolve")
def resolve_review_group(
    body: ResolveReviewRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    updated = 0
    rule_id: int | None = None
    pattern = body.merchant_clean.strip()
    cat_obj = (
        db.query(Category)
        .filter(Category.id == body.category_id, Category.user_id == user.id)
        .one_or_none()
    )
    if cat_obj is None:
        raise HTTPException(status_code=404, detail="Category not found")

    def _sync_type(t: Transaction) -> None:
        if body.txn_type_override:
            t.txn_type = body.txn_type_override
            return
        if cat_obj is None:
            return
        if cat_obj.kind == "income" and t.direction == "credit":
            t.txn_type = "income"
        elif cat_obj.kind == "expense" and t.direction == "debit":
            t.txn_type = "expense"
        elif cat_obj.kind == "investment":
            t.txn_type = "investment_flow"
        elif cat_obj.kind == "transfer":
            t.txn_type = "transfer"

    if body.save_rule:
        rule = MerchantRule(
            user_id=user.id,
            match_field="merchant_clean",
            match_type="exact",
            pattern=pattern,
            category_id=body.category_id,
            txn_type_override=body.txn_type_override,
            created_from_review=True,
        )
        db.add(rule)
        db.flush()
        rule_id = rule.id
        updated = apply_single_rule_retroactively(db, user_id=user.id, rule=rule)
        matched_rows = (
            db.query(Transaction)
            .filter(
                Transaction.user_id == user.id,
                func.lower(func.trim(Transaction.merchant_clean)) == pattern.lower(),
            )
            .all()
        )
        for t in matched_rows:
            _sync_type(t)
    else:
        rows = (
            db.query(Transaction)
            .filter(
                Transaction.user_id == user.id,
                func.lower(func.trim(Transaction.merchant_clean)) == pattern.lower(),
                Transaction.needs_review.is_(True),
            )
            .all()
        )
        for t in rows:
            t.category_id = body.category_id
            t.categorized_by = "user"
            t.confidence = 1.0
            t.needs_review = False
            _sync_type(t)
            updated += 1

    record_audit(
        db,
        user_id=user.id,
        action="review.resolve",
        resource_type="merchant_rule",
        resource_id=str(rule_id or ""),
        meta={"merchant_clean": body.merchant_clean, "updated_transactions": updated},
    )
    db.commit()
    return {"ok": True, "rule_id": rule_id, "updated_transactions": updated}


@router.post("/review-queue/link-asset")
def confirm_asset_link(
    body: LinkAssetRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    txn = (
        db.query(Transaction)
        .filter(Transaction.id == body.transaction_id, Transaction.user_id == user.id)
        .one_or_none()
    )
    if txn is None:
        raise HTTPException(status_code=404, detail="Transaction not found")

    if body.approve:
        target_id = body.asset_account_id or txn.suggested_asset_account_id
        if target_id is None:
            raise HTTPException(status_code=400, detail="Missing asset_account_id")
        asset = db.query(Account).filter(Account.id == target_id, Account.user_id == user.id).one_or_none()
        if asset is None:
            raise HTTPException(status_code=404, detail="Target asset account not found")
        txn.linked_asset_account_id = asset.id
        txn.suggested_asset_account_id = None
        if asset.kind != "loan":
            txn.txn_type = "investment_flow"
        txn.needs_review = False
        # Update portfolio balance accordingly
        delta = txn.amount_minor if txn.direction == "debit" else -txn.amount_minor
        if asset.is_liability:
            asset.current_balance_minor = max(0, asset.current_balance_minor - delta)
        else:
            asset.current_balance_minor = max(0, asset.current_balance_minor + delta)
    else:
        txn.suggested_asset_account_id = None

    record_audit(
        db,
        user_id=user.id,
        action="review.link_asset",
        resource_type="transaction",
        resource_id=str(txn.id),
        meta={"approve": body.approve, "asset_account_id": txn.linked_asset_account_id},
    )
    db.commit()
    return {"ok": True, "transaction_id": txn.id, "linked_asset_account_id": txn.linked_asset_account_id}
