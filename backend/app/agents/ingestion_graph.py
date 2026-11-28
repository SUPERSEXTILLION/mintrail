import asyncio
import hashlib
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session, sessionmaker

from app.agents.models import LLMGateway, TokenLedger, resolve_model_tiers
from app.agents.schemas import ExtractedTransactionItem, StatementChunkOutput
from app.core.config import Settings
from app.core.dedup import build_dedup_key, normalize_utr
from app.core.documents import PdfChunk, chunk_pdf_pages, detect_file_format, load_tabular_rows
from app.core.money import format_minor, parse_to_minor
from app.core.pii import redact_pii_text
from app.core.storage import build_storage
from app.core.verifier import ExtractedRow, verify_statement_balance
from app.models.tables import Account, Category, EnrichmentRecord, StatementImport, Transaction, User
from app.services.audit import record_audit
from app.services.categories import ensure_default_categories
from app.services.reconciler import run_reconciliation
from app.services.rules import apply_rules_for_transactions

logger = logging.getLogger("mintrail.ingestion")

_MAX_SELF_HEAL_RETRIES = 2
_REVIEW_CONFIDENCE_THRESHOLD = 0.75


@dataclass
class IngestionDependencies:
    settings: Settings
    session_factory: sessionmaker[Session]
    gemini: Any = None
    emit_event: Callable[[dict], None] | None = None


class IngestionState(TypedDict, total=False):
    import_id: int
    user_id: int
    owner_name: str | None
    account_id: int | None
    source_role: str
    file_name: str
    file_format: str
    file_bytes: bytes
    pdf_password: str | None
    storage_uri: str | None
    models: dict[str, str]
    chunks: list[PdfChunk]
    chunk_outputs: dict[int, StatementChunkOutput]
    opening_balance_minor: int | None
    closing_balance_minor: int | None
    period_start: date | None
    period_end: date | None
    provider: str
    merged_rows: list[tuple[int, ExtractedTransactionItem]]
    suspect_chunks: list[int]
    retry_count: int
    balance_verified: bool
    balance_delta_minor: int
    warnings: list[str]
    inserted_txn_ids: list[int]
    rows_inserted: int
    rows_skipped_dedup: int
    rows_flagged_review: int


def _parse_iso_date(raw: str | None) -> date | None:
    if not raw:
        return None
    cleaned = raw.strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d %b %Y", "%d/%m/%y"):
        try:
            return datetime.strptime(cleaned, fmt).date()
        except ValueError:
            continue
    return None


def _safe_minor(raw: str | None) -> int | None:
    if raw is None or not str(raw).strip():
        return None
    try:
        return parse_to_minor(str(raw))
    except ValueError:
        return None


def _heuristic_map_columns(headers: list[str]) -> dict[str, int | None]:
    low = [h.lower() for h in headers]

    def find(*keys: str) -> int | None:
        for idx, h in enumerate(low):
            if any(k in h for k in keys):
                return idx
        return None

    return {
        "date_col": find("date") or 0,
        "narration_col": find("narration", "description", "detail", "particular") or 1,
        "debit_col": find("withdrawal", "debit", "dr"),
        "credit_col": find("deposit", "credit", "cr"),
        "amount_col": find("amount"),
        "balance_col": find("balance"),
        "ref_col": find("ref", "chq", "utr"),
    }


def _emit(deps: IngestionDependencies, import_id: int, stage: str, progress: int, detail: str = "") -> None:
    logger.info("Import #%s [%s %d%%] %s", import_id, stage, progress, detail)
    with deps.session_factory() as db:
        imp = db.get(StatementImport, import_id)
        if imp:
            imp.stage = stage
            imp.progress_pct = progress
            if stage == "processing":
                imp.status = "processing"
            db.commit()
    if deps.emit_event:
        deps.emit_event(
            {
                "import_id": import_id,
                "stage": stage,
                "progress_pct": progress,
                "detail": detail,
            }
        )


def build_ingestion_graph(
    deps: IngestionDependencies,
    token_ledger: TokenLedger,
    *,
    model_overrides: dict | None = None,
):
    gateway = deps.gemini or LLMGateway(deps.settings, overrides=model_overrides)
    ai_injected = deps.gemini is not None

    def _ai_ready_for(model_id: str) -> bool:
        if ai_injected:
            return True
        return hasattr(gateway, "can_run_model") and gateway.can_run_model(model_id)

    async def node_intake(state: IngestionState) -> IngestionState:
        _emit(deps, state["import_id"], "intake", 10, "Decrypting and scrubbing PII")
        fmt = state["file_format"]
        if fmt == "pdf":
            chunks = chunk_pdf_pages(
                state["file_bytes"],
                password=state.get("pdf_password"),
                pages_per_chunk=4,
                max_pages=deps.settings.max_pdf_pages,
                owner_name=state.get("owner_name"),
            )
            return {"chunks": chunks, "chunk_outputs": {}, "retry_count": 0, "warnings": []}
        return {"chunks": [], "chunk_outputs": {}, "retry_count": 0, "warnings": []}

    async def node_extract(state: IngestionState) -> IngestionState:
        _emit(deps, state["import_id"], "extracting", 30, "Extracting statement transactions")
        fmt = state["file_format"]
        models = state["models"]
        chunk_outputs: dict[int, StatementChunkOutput] = dict(state.get("chunk_outputs") or {})

        if fmt == "pdf":
            vision_model = models["vision"]
            chunks = state["chunks"]
            sem = asyncio.Semaphore(4)

            async def _run_chunk(chunk: PdfChunk):
                async with sem:
                    last_exc: Exception | None = None
                    for attempt in range(3):
                        try:
                            out, usage = await gateway.extract_pdf_chunk(
                                chunk_index=chunk.chunk_index,
                                page_pngs=chunk.page_pngs,
                                model_id=vision_model,
                                source_role=state["source_role"],
                            )
                            token_ledger.record(vision_model, usage)
                            return chunk.chunk_index, out
                        except Exception as exc:
                            last_exc = exc
                            msg = str(exc).lower()
                            retryable = any(
                                tok in msg
                                for tok in ("429", "503", "resource_exhausted", "unavailable", "timeout")
                            )
                            if not retryable or attempt == 2:
                                raise
                            await asyncio.sleep(1.5 * (2**attempt))
                    assert last_exc is not None
                    raise last_exc

            results = await asyncio.gather(*[_run_chunk(c) for c in chunks])
            for c_idx, out in results:
                chunk_outputs[c_idx] = out
        elif fmt in {"csv", "xlsx", "xls"}:
            headers, rows = load_tabular_rows(
                state["file_bytes"],
                file_format=fmt,
                max_rows=deps.settings.max_tabular_rows,
            )
            col_map = _heuristic_map_columns(headers)
            has_amt_col = any(col_map[k] is not None for k in ("debit_col", "credit_col", "amount_col"))
            if (col_map["date_col"] is None or not has_amt_col) and _ai_ready_for(models["fast"]):
                try:
                    mapped, usage = await gateway.map_spreadsheet_columns(
                        headers=headers,
                        sample_rows=rows[:5],
                        model_id=models["fast"],
                    )
                    token_ledger.record(models["fast"], usage)
                    col_map = {
                        "date_col": mapped.date_col,
                        "narration_col": mapped.narration_col,
                        "debit_col": mapped.debit_col,
                        "credit_col": mapped.credit_col,
                        "amount_col": mapped.amount_col,
                        "balance_col": mapped.balance_col,
                        "ref_col": mapped.ref_col,
                    }
                except Exception as exc:
                    logger.warning("AI spreadsheet column mapping fallback failed: %s", exc)
            extracted_rows: list[ExtractedTransactionItem] = []

            def _cell(row_vals: list[str], idx: int | None) -> str:
                if idx is None or idx >= len(row_vals):
                    return ""
                return row_vals[idx]

            for row in rows:
                dt = _parse_iso_date(_cell(row, col_map["date_col"]))
                if dt is None:
                    continue
                nar = redact_pii_text(
                    _cell(row, col_map["narration_col"]),
                    owner_name=state.get("owner_name"),
                )
                dr_raw = _cell(row, col_map["debit_col"])
                cr_raw = _cell(row, col_map["credit_col"])
                amt_raw = _cell(row, col_map["amount_col"])
                bal_raw = _cell(row, col_map["balance_col"])
                ref_raw = _cell(row, col_map["ref_col"])

                direction = "debit"
                chosen_amt = ""
                if dr_raw and _safe_minor(dr_raw):
                    direction = "debit"
                    chosen_amt = dr_raw
                elif cr_raw and _safe_minor(cr_raw):
                    direction = "credit"
                    chosen_amt = cr_raw
                elif amt_raw and _safe_minor(amt_raw):
                    minor_val = _safe_minor(amt_raw) or 0
                    direction = "debit" if minor_val < 0 else "credit"
                    chosen_amt = format_minor(abs(minor_val))
                else:
                    continue

                extracted_rows.append(
                    ExtractedTransactionItem(
                        txn_date=dt.isoformat(),
                        direction=direction,
                        amount=chosen_amt,
                        running_balance=bal_raw or None,
                        raw_narration=nar,
                        merchant_clean=nar.split("/")[1].strip()
                        if "/" in nar and len(nar.split("/")) > 1
                        else nar[:60],
                        upi_remark=nar.split("/")[-1].strip() if "/" in nar else "",
                        payment_channel="upi" if "upi" in nar.lower() else "other",
                        utr_ref=normalize_utr(ref_raw),
                    )
                )
            chunk_outputs[0] = StatementChunkOutput(
                provider=state["file_name"],
                rows=extracted_rows,
            )
        else:
            # TXT statement -> send scrubbed plain text via LLMGateway text extraction
            scrubbed = redact_pii_text(
                state["file_bytes"].decode("utf-8", errors="replace"),
                owner_name=state.get("owner_name"),
            )
            if hasattr(gateway, "extract_text_statement"):
                out, usage = await gateway.extract_text_statement(
                    text_content=scrubbed,
                    model_id=models["fast"],
                    source_role=state["source_role"],
                )
                token_ledger.record(models["fast"], usage)
            else:
                out, usage = await gateway.extract_pdf_chunk(
                    chunk_index=0,
                    page_pngs=[scrubbed.encode("utf-8")],
                    model_id=models["vision"],
                    source_role=state["source_role"],
                )
                token_ledger.record(models["vision"], usage)
            chunk_outputs[0] = out

        return {"chunk_outputs": chunk_outputs}

    async def node_verify(state: IngestionState) -> IngestionState:
        _emit(deps, state["import_id"], "verifying", 50, "Verifying opening/closing balance math")
        chunk_outputs = state["chunk_outputs"]
        merged: list[tuple[int, ExtractedTransactionItem]] = []
        opening_minor: int | None = None
        closing_minor: int | None = None
        p_start: date | None = None
        p_end: date | None = None
        provider = ""

        for c_idx in sorted(chunk_outputs.keys()):
            co = chunk_outputs[c_idx]
            if co.provider and not provider:
                provider = co.provider
            if co.opening_balance and opening_minor is None:
                opening_minor = _safe_minor(co.opening_balance)
            if co.closing_balance:
                closing_minor = _safe_minor(co.closing_balance)
            if co.period_start and p_start is None:
                p_start = _parse_iso_date(co.period_start)
            if co.period_end:
                p_end = _parse_iso_date(co.period_end)
            for item in co.rows:
                merged.append((c_idx, item))

        if state["source_role"] != "canonical_ledger":
            return {
                "merged_rows": merged,
                "opening_balance_minor": opening_minor,
                "closing_balance_minor": closing_minor,
                "period_start": p_start,
                "period_end": p_end,
                "provider": provider,
                "balance_verified": True,
                "balance_delta_minor": 0,
                "suspect_chunks": [],
            }

        ver_rows: list[ExtractedRow] = []
        for c_idx, item in merged:
            amt = _safe_minor(item.amount)
            if amt is None:
                continue
            ver_rows.append(
                ExtractedRow(
                    chunk_index=c_idx,
                    direction=item.direction,
                    amount_minor=abs(amt),
                    running_balance_minor=_safe_minor(item.running_balance),
                )
            )
        ver = verify_statement_balance(
            opening_balance_minor=opening_minor,
            closing_balance_minor=closing_minor,
            rows=ver_rows,
        )
        return {
            "merged_rows": merged,
            "opening_balance_minor": opening_minor,
            "closing_balance_minor": closing_minor,
            "period_start": p_start,
            "period_end": p_end,
            "provider": provider,
            "balance_verified": ver.verified,
            "balance_delta_minor": ver.delta_minor,
            "suspect_chunks": ver.suspect_chunks,
            "warnings": ver.warnings,
        }

    def route_after_verify(state: IngestionState) -> str:
        if (
            not state.get("balance_verified", True)
            and state.get("suspect_chunks")
            and state.get("retry_count", 0) < _MAX_SELF_HEAL_RETRIES
            and state["file_format"] == "pdf"
        ):
            return "retry_neon"
        return "commit"

    async def node_retry_neon(state: IngestionState) -> IngestionState:
        retry_num = state.get("retry_count", 0) + 1
        _emit(
            deps,
            state["import_id"],
            "self_healing",
            55,
            f"Retrying mismatched chunks for balance accuracy (attempt {retry_num})",
        )
        advisor_model = state["models"]["advisor"]
        chunk_outputs = dict(state["chunk_outputs"])
        chunks_by_idx = {c.chunk_index: c for c in state["chunks"]}

        for c_idx in state["suspect_chunks"]:
            chunk = chunks_by_idx.get(c_idx)
            if not chunk:
                continue
            out, usage = await gateway.extract_pdf_chunk(
                chunk_index=chunk.chunk_index,
                page_pngs=chunk.page_pngs,
                model_id=advisor_model,
                source_role=state["source_role"],
            )
            token_ledger.record(advisor_model, usage)
            chunk_outputs[c_idx] = out

        return {"chunk_outputs": chunk_outputs, "retry_count": retry_num}

    async def node_commit(state: IngestionState) -> IngestionState:
        _emit(deps, state["import_id"], "committing", 68, "Deduplicating and writing ledger rows")
        inserted_ids: list[int] = []
        inserted = 0
        skipped = 0

        with deps.session_factory() as db:
            seen_counts: dict[tuple[str, str, int, str], int] = {}
            if state["source_role"] == "enrichment":
                for _c_idx, item in state["merged_rows"]:
                    dt = _parse_iso_date(item.txn_date)
                    amt = _safe_minor(item.amount)
                    if dt is None or amt is None:
                        continue
                    db.add(
                        EnrichmentRecord(
                            user_id=state["user_id"],
                            import_id=state["import_id"],
                            provider=state.get("provider") or "payment_app",
                            txn_date=dt,
                            txn_time=item.txn_time,
                            amount_minor=abs(amt),
                            direction=item.direction,
                            status=item.status,
                            provider_txn_id=item.provider_txn_id or "",
                            utr_ref=normalize_utr(item.utr_ref),
                            display_title=item.merchant_clean or item.raw_narration[:160],
                            details_json={"raw_narration": item.raw_narration},
                        )
                    )
                    inserted += 1
            else:
                account_id = state["account_id"]
                if account_id is None:
                    raise ValueError("Canonical ledger imports require an account_id")

                existing_keys = {
                    row[0]
                    for row in db.query(Transaction.dedup_key)
                    .filter(Transaction.account_id == account_id)
                    .all()
                }
                for _c_idx, item in state["merged_rows"]:
                    if item.status == "failed":
                        continue
                    dt = _parse_iso_date(item.txn_date)
                    amt = _safe_minor(item.amount)
                    if dt is None or amt is None:
                        continue
                    amt_abs = abs(amt)
                    occ_sig = (dt.isoformat(), item.direction, amt_abs, item.raw_narration[:80].lower())
                    occ_idx = seen_counts.get(occ_sig, 0)
                    seen_counts[occ_sig] = occ_idx + 1

                    dkey = build_dedup_key(
                        account_id=account_id,
                        txn_date=dt,
                        direction=item.direction,
                        amount_minor=amt_abs,
                        raw_narration=item.raw_narration,
                        utr_ref=item.utr_ref,
                        occurrence_index=occ_idx,
                    )
                    if dkey in existing_keys:
                        skipped += 1
                        continue
                    existing_keys.add(dkey)

                    txn = Transaction(
                        user_id=state["user_id"],
                        account_id=account_id,
                        import_id=state["import_id"],
                        dedup_key=dkey,
                        txn_date=dt,
                        value_date=_parse_iso_date(item.value_date),
                        txn_time=item.txn_time,
                        direction=item.direction,
                        amount_minor=amt_abs,
                        running_balance_minor=_safe_minor(item.running_balance),
                        txn_type="income" if item.direction == "credit" else "expense",
                        raw_narration=item.raw_narration,
                        merchant_clean=item.merchant_clean or item.raw_narration[:80],
                        upi_remark=item.upi_remark,
                        payment_channel=item.payment_channel,
                        utr_ref=normalize_utr(item.utr_ref),
                        needs_review=True,
                        confidence=0.0,
                    )
                    db.add(txn)
                    db.flush()
                    inserted_ids.append(txn.id)
                    inserted += 1

                # Update account closing balance if verified and statement has closing balance
                acct = db.get(Account, account_id)
                if acct and state.get("closing_balance_minor") is not None:
                    acct.current_balance_minor = state["closing_balance_minor"]
                    if state.get("period_end"):
                        acct.balance_as_of = state["period_end"]

            db.commit()

        return {
            "inserted_txn_ids": inserted_ids,
            "rows_inserted": inserted,
            "rows_skipped_dedup": skipped,
        }

    async def node_categorize(state: IngestionState) -> IngestionState:
        _emit(deps, state["import_id"], "categorizing", 82, "Applying merchant rules and smart tagging")
        inserted_ids = state.get("inserted_txn_ids") or []
        if not inserted_ids:
            return {"rows_flagged_review": 0}

        fast_model = state["models"]["fast"]
        flagged = 0

        with deps.session_factory() as db:
            cats = ensure_default_categories(db, user_id=state["user_id"])
            cat_by_lower = {c.name.lower(): c for c in cats}
            cat_names = [c.name for c in cats]

            txns = db.query(Transaction).filter(Transaction.id.in_(inserted_ids)).all()
            # 1. Local merchant rules first (0 tokens!)
            apply_rules_for_transactions(db, user_id=state["user_id"], transactions=txns)

            # 2. Remaining unmatched -> batch to configured AI provider (or stay in offline HIL mode)
            unmatched = [t for t in txns if t.categorized_by != "rule"]
            warnings = list(state.get("warnings") or [])
            if unmatched and _ai_ready_for(fast_model):
                batch_size = 40
                for start in range(0, len(unmatched), batch_size):
                    batch = unmatched[start : start + batch_size]
                    payload = [
                        {
                            "index": idx,
                            "merchant_clean": t.merchant_clean,
                            "upi_remark": t.upi_remark,
                            "enrichment_title": t.enrichment_title or "",
                            "direction": t.direction,
                            "amount_minor": t.amount_minor,
                        }
                        for idx, t in enumerate(batch)
                    ]
                    out, usage = await gateway.categorize_batch(
                        items=payload,
                        categories=cat_names,
                        model_id=fast_model,
                    )
                    token_ledger.record(fast_model, usage)
                    for assign in out.assignments:
                        if 0 <= assign.index < len(batch):
                            txn = batch[assign.index]
                            cat: Category | None = cat_by_lower.get(assign.category_name.strip().lower())
                            if cat is not None:
                                txn.category_id = cat.id
                            txn.txn_type = assign.txn_type
                            txn.categorized_by = "ai"
                            txn.confidence = assign.confidence
                            txn.needs_review = assign.confidence < _REVIEW_CONFIDENCE_THRESHOLD
            elif unmatched:
                for txn in unmatched:
                    txn.categorized_by = "offline"
                    txn.needs_review = True
                warnings.append(
                    "Offline mode active (no AI provider configured): "
                    "unmatched transactions queued for manual review."
                )

            flagged = sum(1 for t in txns if t.needs_review)
            db.commit()

        return {"rows_flagged_review": flagged, "warnings": warnings}

    async def node_reconcile(state: IngestionState) -> IngestionState:
        _emit(
            deps, state["import_id"], "reconciling", 92, "Pairing transfers, enrichments, and recurring bills"
        )
        with deps.session_factory() as db:
            run_reconciliation(db, user_id=state["user_id"])
            # Recount flagged review rows after reconciliation clears self-transfers & ATM rows
            inserted_ids = state.get("inserted_txn_ids") or []
            flagged = 0
            if inserted_ids:
                flagged = (
                    db.query(Transaction)
                    .filter(Transaction.id.in_(inserted_ids), Transaction.needs_review.is_(True))
                    .count()
                )
            imp = db.get(StatementImport, state["import_id"])
            if imp:
                imp.provider = state.get("provider") or imp.provider
                imp.period_start = state.get("period_start")
                imp.period_end = state.get("period_end")
                imp.opening_balance_minor = state.get("opening_balance_minor")
                imp.closing_balance_minor = state.get("closing_balance_minor")
                imp.balance_verified = bool(state.get("balance_verified", False))
                imp.balance_delta_minor = int(state.get("balance_delta_minor", 0))
                imp.rows_inserted = int(state.get("rows_inserted", 0))
                imp.rows_skipped_dedup = int(state.get("rows_skipped_dedup", 0))
                imp.rows_flagged_review = flagged
                imp.token_usage_json = token_ledger.by_model
                imp.estimated_cost_usd = token_ledger.total_cost_usd()
                imp.warnings_json = state.get("warnings") or []
                imp.status = "completed" if imp.balance_verified else "completed_with_warnings"
                imp.stage = "completed"
                imp.progress_pct = 100
                imp.completed_at = datetime.now(UTC)

                # Optional auto-purge of raw file after verified import
                user = db.get(User, state["user_id"])
                if (
                    imp.storage_uri
                    and imp.balance_verified
                    and (deps.settings.auto_purge_files or (user and user.auto_purge_files))
                ):
                    build_storage(deps.settings).delete(uri=imp.storage_uri)
                    imp.storage_uri = None

                record_audit(
                    db,
                    user_id=state["user_id"],
                    action="statement.import_complete",
                    resource_type="statement_import",
                    resource_id=str(imp.id),
                    meta={
                        "rows_inserted": imp.rows_inserted,
                        "rows_skipped_dedup": imp.rows_skipped_dedup,
                        "balance_verified": imp.balance_verified,
                        "estimated_cost_usd": imp.estimated_cost_usd,
                    },
                )
            db.commit()

        _emit(deps, state["import_id"], "completed", 100, "Import complete")
        return {"rows_flagged_review": flagged}

    graph = StateGraph(IngestionState)
    graph.add_node("intake", node_intake)
    graph.add_node("extract", node_extract)
    graph.add_node("verify", node_verify)
    graph.add_node("retry_neon", node_retry_neon)
    graph.add_node("commit", node_commit)
    graph.add_node("categorize", node_categorize)
    graph.add_node("reconcile", node_reconcile)

    graph.add_edge(START, "intake")
    graph.add_edge("intake", "extract")
    graph.add_edge("extract", "verify")
    graph.add_conditional_edges(
        "verify",
        route_after_verify,
        {"retry_neon": "retry_neon", "commit": "commit"},
    )
    graph.add_edge("retry_neon", "verify")
    graph.add_edge("commit", "categorize")
    graph.add_edge("categorize", "reconcile")
    graph.add_edge("reconcile", END)
    return graph.compile()


async def run_statement_ingestion(
    *,
    deps: IngestionDependencies,
    user_id: int,
    account_id: int | None,
    source_role: str,
    file_name: str,
    file_bytes: bytes,
    pdf_password: str | None = None,
    existing_import_id: int | None = None,
) -> int:
    from app.core.security import sanitize_upload_filename

    safe_file_name = sanitize_upload_filename(file_name)
    file_format = detect_file_format(safe_file_name)
    file_hash = hashlib.sha256(file_bytes).hexdigest()
    storage = build_storage(deps.settings)
    storage_uri = storage.save(key=f"user_{user_id}/{file_hash[:16]}_{safe_file_name}", data=file_bytes)

    with deps.session_factory() as db:
        user = db.get(User, user_id)
        owner_name = user.display_name if user else None
        user_overrides = dict(user.model_overrides_json or {}) if user else None
        models = resolve_model_tiers(deps.settings, user_overrides)
        if existing_import_id is None:
            imp = StatementImport(
                user_id=user_id,
                account_id=account_id,
                source_role=source_role,
                file_name=file_name,
                file_hash_sha256=file_hash,
                file_format=file_format,
                storage_uri=storage_uri,
                status="processing",
                stage="queued",
                progress_pct=5,
            )
            db.add(imp)
            db.flush()
            import_id = imp.id
        else:
            import_id = existing_import_id
            imp = db.get(StatementImport, import_id)
            if imp:
                imp.storage_uri = storage_uri
                imp.status = "processing"
        db.commit()

    ledger = TokenLedger()
    compiled = build_ingestion_graph(deps, ledger, model_overrides=user_overrides)
    try:
        await compiled.ainvoke(
            {
                "import_id": import_id,
                "user_id": user_id,
                "owner_name": owner_name,
                "account_id": account_id,
                "source_role": source_role,
                "file_name": file_name,
                "file_format": file_format,
                "file_bytes": file_bytes,
                "pdf_password": pdf_password,
                "storage_uri": storage_uri,
                "models": models,
            }
        )
    except Exception as exc:
        with deps.session_factory() as db:
            imp = db.get(StatementImport, import_id)
            if imp:
                imp.status = "failed"
                imp.stage = "failed"
                imp.error_message = str(exc)
                db.commit()
        if deps.emit_event:
            deps.emit_event(
                {"import_id": import_id, "stage": "failed", "progress_pct": 100, "detail": str(exc)}
            )
        raise

    return import_id
