from dataclasses import dataclass, field


@dataclass(frozen=True)
class ExtractedRow:
    chunk_index: int
    direction: str  # "debit" | "credit"
    amount_minor: int
    running_balance_minor: int | None = None


@dataclass
class VerificationResult:
    verified: bool
    expected_closing_minor: int | None
    actual_closing_minor: int | None
    delta_minor: int
    suspect_chunks: list[int] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def verify_statement_balance(
    *,
    opening_balance_minor: int | None,
    closing_balance_minor: int | None,
    rows: list[ExtractedRow],
) -> VerificationResult:
    """Verify exact integer balance continuity across extracted statement rows."""
    warnings: list[str] = []
    suspect: set[int] = set()

    total_credits = sum(r.amount_minor for r in rows if r.direction == "credit")
    total_debits = sum(r.amount_minor for r in rows if r.direction == "debit")

    running = opening_balance_minor
    for idx, row in enumerate(rows):
        signed = row.amount_minor if row.direction == "credit" else -row.amount_minor
        if running is not None:
            expected_running = running + signed
            if row.running_balance_minor is not None and row.running_balance_minor != expected_running:
                suspect.add(row.chunk_index)
                warnings.append(
                    f"Row {idx} (chunk {row.chunk_index}) running balance mismatch: "
                    f"expected {expected_running}, got {row.running_balance_minor}"
                )
                # Re-sync running tracker so downstream chunks are not falsely blamed
                running = row.running_balance_minor
            else:
                running = expected_running
        elif row.running_balance_minor is not None:
            running = row.running_balance_minor

    if opening_balance_minor is None or closing_balance_minor is None:
        verified = len(suspect) == 0
        return VerificationResult(
            verified=verified,
            expected_closing_minor=running,
            actual_closing_minor=closing_balance_minor,
            delta_minor=0,
            suspect_chunks=sorted(suspect),
            warnings=warnings,
        )

    expected_closing = opening_balance_minor + total_credits - total_debits
    delta = closing_balance_minor - expected_closing
    if delta != 0 and not suspect and rows:
        suspect.add(rows[-1].chunk_index)
        warnings.append(
            f"Statement closing balance mismatch: expected {expected_closing}, "
            f"got {closing_balance_minor} (delta {delta} minor units)"
        )

    return VerificationResult(
        verified=(delta == 0 and len(suspect) == 0),
        expected_closing_minor=expected_closing,
        actual_closing_minor=closing_balance_minor,
        delta_minor=delta,
        suspect_chunks=sorted(suspect),
        warnings=warnings,
    )
