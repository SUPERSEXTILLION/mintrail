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
_ADDRESS_LINE_RE = re.compile(
    r"(?im)^((?:mailing\s+|correspondence\s+|residential\s+)?address|pin(?:\s*code)?)\s*[:\-]\s*(.+)$"
)
_PINCODE_RE = re.compile(r"(?i)\b(?:pin(?:code)?\s*[:\-]?\s*)([1-9]\d{5})\b")


def _mask_keep_last4(digits: str) -> str:
    if len(digits) <= 4:
        return "XXXX"
    return "X" * (len(digits) - 4) + digits[-4:]


def redact_pii_text(text: str, *, owner_name: str | None = None) -> str:
    """Scrub personal identifiers (email, phone, PAN, CIF, account #, address, owner name)."""
    if not text:
        return ""
    out = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    out = _ACCOUNT_LABELED_RE.sub(
        lambda m: f"{m.group(1)}: {_mask_keep_last4(m.group(2))}",
        out,
    )
    out = _LABELED_ID_RE.sub(lambda m: f"{m.group(1)}: [REDACTED_ID]", out)
    out = _ADDRESS_LINE_RE.sub(lambda m: f"{m.group(1)}: [REDACTED_ADDRESS]", out)
    out = _PINCODE_RE.sub("PIN: [REDACTED]", out)
    out = _PHONE_RE.sub("[REDACTED_PHONE]", out)
    out = _PAN_RE.sub("[REDACTED_PAN]", out)
    clean_owner = (owner_name or "").strip()
    if len(clean_owner) >= 4:
        out = re.sub(re.escape(clean_owner), "[REDACTED_NAME]", out, flags=re.IGNORECASE)
    return out


def redact_pdf_header_boxes(page, *, owner_name: str | None = None) -> None:
    """Apply PyMuPDF redactions over PII tokens (email, phone, PAN, CIF, account, address, owner)."""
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
    for match in _ADDRESS_LINE_RE.finditer(raw_text):
        addr_val = match.group(2).strip()
        if len(addr_val) >= 5:
            sensitive_tokens.add(addr_val)
    for match in _PINCODE_RE.finditer(raw_text):
        sensitive_tokens.add(match.group(1))

    clean_owner = (owner_name or "").strip()
    if len(clean_owner) >= 4:
        sensitive_tokens.add(clean_owner)

    page_height = getattr(getattr(page, "rect", None), "height", 0) or 0
    header_limit_y = page_height * 0.32 if page_height > 0 else 0

    applied = False
    for token in sensitive_tokens:
        if len(token) < 4:
            continue
        is_owner_token = clean_owner and token.lower() == clean_owner.lower()
        for rect in page.search_for(token):
            # Restrict owner-name masking to the top header band so row self-transfers stay readable
            if is_owner_token and header_limit_y > 0 and rect.y0 > header_limit_y:
                continue
            page.add_redact_annot(rect, fill=(0, 0, 0))
            applied = True
    if applied:
        page.apply_redactions()
