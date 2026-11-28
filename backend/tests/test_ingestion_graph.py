from datetime import date

import pymupdf
import pytest

from app.agents.ingestion_graph import IngestionDependencies, run_statement_ingestion
from app.agents.schemas import (
    CategoryAssignment,
    CategoryBatchOutput,
    ExtractedTransactionItem,
    StatementChunkOutput,
)
from app.core.config import Settings
from app.db.session import create_db_engine, init_db, make_session_factory
from app.models.tables import Account, StatementImport, Transaction, User
from app.services.categories import ensure_default_categories


class FakeGeminiClient:
    """Deterministic stub mimicking Gemini 4 Vision OCR + Neon self-heal retry + Hydrogen tagging."""

    def __init__(self, fail_chunk_once: bool = False):
        self.fail_chunk_once = fail_chunk_once
        self.vision_calls: list[tuple[int, str]] = []
        self.tagger_calls: int = 0

    async def extract_pdf_chunk(
        self,
        *,
        chunk_index: int,
        page_pngs: list[bytes],
        model_id: str,
        source_role: str,
    ) -> tuple[StatementChunkOutput, dict]:
        self.vision_calls.append((chunk_index, model_id))
        if self.fail_chunk_once and chunk_index == 0 and len(self.vision_calls) == 1:
            # Intentionally drop one row on first pass so balance verifier triggers Neon retry!
            out = StatementChunkOutput(
                provider="Synthetic Bank",
                period_start="2025-04-01",
                period_end="2025-04-30",
                opening_balance="10000.00",
                closing_balance="9500.00",
                rows=[
                    ExtractedTransactionItem(
                        txn_date="2025-04-04",
                        direction="debit",
                        amount="200.00",
                        running_balance="9800.00",
                        raw_narration="UPI/SWIGGY/509400000001/dinner",
                        merchant_clean="Swiggy",
                        upi_remark="dinner",
                        payment_channel="upi",
                        utr_ref="509400000001",
                    )
                ],
            )
            return out, {"input_tokens": 500, "output_tokens": 120}

        out = StatementChunkOutput(
            provider="Synthetic Bank",
            period_start="2025-04-01",
            period_end="2025-04-30",
            opening_balance="10000.00",
            closing_balance="9500.00",
            rows=[
                ExtractedTransactionItem(
                    txn_date="2025-04-04",
                    direction="debit",
                    amount="200.00",
                    running_balance="9800.00",
                    raw_narration="UPI/SWIGGY/509400000001/dinner",
                    merchant_clean="Swiggy",
                    upi_remark="dinner",
                    payment_channel="upi",
                    utr_ref="509400000001",
                ),
                ExtractedTransactionItem(
                    txn_date="2025-04-05",
                    direction="debit",
                    amount="300.00",
                    running_balance="9500.00",
                    raw_narration="UPI/UNKNOWN PERSON/509400000002/misc",
                    merchant_clean="Unknown Person",
                    upi_remark="misc",
                    payment_channel="upi",
                    utr_ref="509400000002",
                ),
            ],
        )
        return out, {"input_tokens": 600, "output_tokens": 180}

    async def categorize_batch(
        self,
        *,
        items: list[dict],
        categories: list[str],
        model_id: str,
    ) -> tuple[CategoryBatchOutput, dict]:
        self.tagger_calls += 1
        assignments = []
        for item in items:
            if "swiggy" in item["merchant_clean"].lower():
                assignments.append(
                    CategoryAssignment(
                        index=item["index"],
                        category_name="Food & Dining",
                        txn_type="expense",
                        confidence=0.96,
                    )
                )
            else:
                assignments.append(
                    CategoryAssignment(
                        index=item["index"],
                        category_name="Family & Transfers",
                        txn_type="expense",
                        confidence=0.45,  # Low confidence -> needs_review=True
                    )
                )
        return CategoryBatchOutput(assignments=assignments), {"input_tokens": 250, "output_tokens": 80}


def _make_sample_pdf() -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Synthetic Bank Statement\n04/04/2025 SWIGGY 200.00\n05/04/2025 UNKNOWN 300.00",
    )
    data = doc.tobytes()
    doc.close()
    return data


@pytest.mark.asyncio
async def test_langgraph_ingestion_self_heals_balance_mismatch_with_neon_and_is_idempotent(tmp_path):
    settings = Settings(
        database_path=str(tmp_path / "ingest.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        gemini_model_vision="gemini-4-argon",
        gemini_model_advisor="gemini-4-neon",
        gemini_model_fast="gemini-4-hydrogen",
    )
    engine = create_db_engine(settings.database_path)
    init_db(engine)
    SessionLocal = make_session_factory(engine)

    with SessionLocal() as db:
        user = User(email="owner@example.com", display_name="Owner")
        db.add(user)
        db.flush()
        ensure_default_categories(db, user_id=user.id)
        acct = Account(user_id=user.id, name="Synthetic Bank", kind="savings")
        db.add(acct)
        db.commit()
        user_id = user.id
        acct_id = acct.id

    fake = FakeGeminiClient(fail_chunk_once=True)
    events: list[dict] = []
    deps = IngestionDependencies(
        settings=settings,
        session_factory=SessionLocal,
        gemini=fake,
        emit_event=events.append,
    )

    imp_id = await run_statement_ingestion(
        deps=deps,
        user_id=user_id,
        account_id=acct_id,
        source_role="canonical_ledger",
        file_name="apr_2025.pdf",
        file_bytes=_make_sample_pdf(),
    )

    # First call used Argon, balance mismatch triggered Neon retry!
    assert fake.vision_calls[0][1] == "gemini-4-argon"
    assert fake.vision_calls[1][1] == "gemini-4-neon"
    assert any(e["stage"] == "completed" for e in events)

    with SessionLocal() as db:
        imp = db.get(StatementImport, imp_id)
        assert imp is not None
        assert imp.status == "completed"
        assert imp.balance_verified is True
        assert imp.rows_inserted == 2
        assert imp.rows_flagged_review == 1
        assert imp.estimated_cost_usd > 0

        txns = db.query(Transaction).order_by(Transaction.txn_date).all()
        assert len(txns) == 2
        assert txns[0].needs_review is False
        assert txns[1].needs_review is True
        assert txns[0].txn_date == date(2025, 4, 4)

    # Re-uploading exact same statement skips duplicates idempotently
    fake2 = FakeGeminiClient(fail_chunk_once=False)
    deps2 = IngestionDependencies(settings=settings, session_factory=SessionLocal, gemini=fake2)
    imp_id2 = await run_statement_ingestion(
        deps=deps2,
        user_id=user_id,
        account_id=acct_id,
        source_role="canonical_ledger",
        file_name="apr_2025_again.pdf",
        file_bytes=_make_sample_pdf(),
    )
    with SessionLocal() as db:
        imp2 = db.get(StatementImport, imp_id2)
        assert imp2.rows_inserted == 0
        assert imp2.rows_skipped_dedup == 2
        assert db.query(Transaction).count() == 2
