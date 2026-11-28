from datetime import date

from app.core.dedup import build_dedup_key
from app.core.verifier import ExtractedRow, verify_statement_balance


def test_dedup_key_prefers_utr_and_is_idempotent_across_overlapping_imports():
    k1 = build_dedup_key(
        account_id=1,
        txn_date=date(2025, 4, 4),
        direction="debit",
        amount_minor=5000000,
        raw_narration="UPI/SELF/509437067104/transfer",
        utr_ref="509437067104",
    )
    k2 = build_dedup_key(
        account_id=1,
        txn_date=date(2025, 4, 4),
        direction="debit",
        amount_minor=5000000,
        raw_narration="UPI/SELF/509437067104/transfer extra",
        utr_ref="0000509437067104",
    )
    assert k1 == k2

    # Without UTR, same-day identical transactions disambiguate by occurrence index
    n1 = build_dedup_key(
        account_id=1,
        txn_date=date(2025, 4, 18),
        direction="debit",
        amount_minor=2000,
        raw_narration="UPI/CHIEF WARDEN/PAY",
        utr_ref=None,
        occurrence_index=0,
    )
    n2 = build_dedup_key(
        account_id=1,
        txn_date=date(2025, 4, 18),
        direction="debit",
        amount_minor=2000,
        raw_narration="UPI/CHIEF WARDEN/PAY",
        utr_ref=None,
        occurrence_index=1,
    )
    assert n1 != n2


def test_balance_verifier_passes_clean_statement_and_flags_broken_chunk():
    clean_rows = [
        ExtractedRow(chunk_index=0, direction="debit", amount_minor=10000, running_balance_minor=90000),
        ExtractedRow(chunk_index=0, direction="credit", amount_minor=50000, running_balance_minor=140000),
        ExtractedRow(chunk_index=1, direction="debit", amount_minor=40000, running_balance_minor=100000),
    ]
    res = verify_statement_balance(
        opening_balance_minor=100000,
        closing_balance_minor=100000,
        rows=clean_rows,
    )
    assert res.verified is True
    assert res.delta_minor == 0
    assert res.suspect_chunks == []

    # Drop a row in chunk 1 -> balance drifts and flags chunk 1 for Neon self-heal retry
    broken_rows = [
        ExtractedRow(chunk_index=0, direction="debit", amount_minor=10000, running_balance_minor=90000),
        ExtractedRow(chunk_index=1, direction="debit", amount_minor=40000, running_balance_minor=100000),
    ]
    bad = verify_statement_balance(
        opening_balance_minor=100000,
        closing_balance_minor=100000,
        rows=broken_rows,
    )
    assert bad.verified is False
    assert bad.delta_minor != 0
    assert 1 in bad.suspect_chunks
