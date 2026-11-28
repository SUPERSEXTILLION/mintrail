import hashlib
import re
from datetime import date

_SPACE_RE = re.compile(r"\s+")
_DIGITS_ONLY_RE = re.compile(r"^\d{10,}$")


def normalize_utr(utr_ref: str | None) -> str | None:
    if not utr_ref:
        return None
    cleaned = utr_ref.strip().upper()
    if cleaned.startswith("UPI-"):
        cleaned = cleaned[4:]
    cleaned = cleaned.strip()
    if not cleaned or cleaned in {"-", "NA", "N/A", "0", "000000000000000"}:
        return None
    if _DIGITS_ONLY_RE.match(cleaned):
        stripped = cleaned.lstrip("0")
        return stripped if len(stripped) >= 10 else None
    return cleaned if len(cleaned) >= 8 else None


def normalize_narration(raw: str) -> str:
    return _SPACE_RE.sub(" ", (raw or "").strip().lower())


def build_dedup_key(
    *,
    account_id: int,
    txn_date: date,
    direction: str,
    amount_minor: int,
    raw_narration: str,
    utr_ref: str | None = None,
    occurrence_index: int = 0,
) -> str:
    norm_utr = normalize_utr(utr_ref)
    if norm_utr:
        return f"utr:{norm_utr}:{direction}:{amount_minor}"
    payload = "|".join(
        [
            str(account_id),
            txn_date.isoformat(),
            direction,
            str(amount_minor),
            normalize_narration(raw_narration)[:120],
            str(occurrence_index),
        ]
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]
    return f"h:{digest}"
