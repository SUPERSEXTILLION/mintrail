import re

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"(?:\+91[\s-]?)?\b[6-9]\d{9}\b")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_LABELED_ID_RE = re.compile(
    r"(?i)\b(cif(?:\s+number|\s+no\.?)?|cust(?:omer)?\s*id|crn|ckyc(?:\s+number)?)\s*[:\-]?\s*([A-Za-z0-9xX]{5,24})"
)
_ACCOUNT_LABELED_RE = re.compile(
    r"(?i)\b(account\s*(?:number|no\.?)|a/c\s*(?:number|no\.?))\s*[:\-]?\s*(\d{8,18})"
)


def _mask_keep_last4(digits: str) -> str:
    if len(digits) <= 4:
        return "XXXX"
    return "X" * (len(digits) - 4) + digits[-4:]


def redact_pii_text(text: str) -> str:
    """Scrub personal identifiers from statement text while preserving last-4 account digits."""
    if not text:
        return ""
    out = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    out = _ACCOUNT_LABELED_RE.sub(
        lambda m: f"{m.group(1)}: {_mask_keep_last4(m.group(2))}",
        out,
    )
    out = _LABELED_ID_RE.sub(lambda m: f"{m.group(1)}: [REDACTED_ID]", out)
    out = _PHONE_RE.sub("[REDACTED_PHONE]", out)
    out = _PAN_RE.sub("[REDACTED_PAN]", out)
    return out


def redact_pdf_header_boxes(page) -> None:
    """Apply PyMuPDF redactions over email/phone/CIF/CKYC/address tokens on page 1 before PNG render."""
    raw_text = page.get_text("text") or ""
    if not raw_text:
        return
    sensitive_tokens: set[str] = set()
    for pattern in (_EMAIL_RE, _PHONE_RE, _PAN_RE):
        sensitive_tokens.update(pattern.findall(raw_text))
    for match in _LABELED_ID_RE.finditer(raw_text):
        sensitive_tokens.add(match.group(2))
    for match in _ACCOUNT_LABELED_RE.finditer(raw_text):
        full_num = match.group(2)
        if len(full_num) > 4:
            sensitive_tokens.add(full_num[:-4])

    for token in sensitive_tokens:
        if len(token) < 5:
            continue
        for rect in page.search_for(token):
            page.add_redact_annot(rect, fill=(0, 0, 0))
    if sensitive_tokens:
        page.apply_redactions()
