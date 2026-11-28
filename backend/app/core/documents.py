import csv
import io
from dataclasses import dataclass

import openpyxl
import pymupdf

from app.core.pii import redact_pdf_header_boxes, redact_pii_text


@dataclass
class PdfChunk:
    chunk_index: int
    page_numbers: list[int]
    page_pngs: list[bytes]
    scrubbed_text: str


def detect_file_format(file_name: str) -> str:
    lower = file_name.strip().lower()
    for ext in ("pdf", "xlsx", "xls", "csv", "txt"):
        if lower.endswith(f".{ext}"):
            return ext
    raise ValueError(f"Unsupported statement format for file: {file_name}")


def validate_file_signature(file_bytes: bytes, *, file_format: str) -> None:
    """Verify basic file magic bytes match the declared extension."""
    head = file_bytes[:16]
    if file_format == "pdf" and b"%PDF-" not in file_bytes[:1024]:
        raise ValueError("Uploaded file does not appear to be a valid PDF")
    if file_format == "xlsx" and not head.startswith(b"PK\x03\x04"):
        raise ValueError("Uploaded file does not appear to be a valid XLSX workbook")
    if file_format == "xls" and not (
        head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1") or head.startswith(b"<")
    ):
        raise ValueError("Uploaded file does not appear to be a valid XLS workbook")


def chunk_pdf_pages(
    pdf_bytes: bytes,
    *,
    password: str | None = None,
    pages_per_chunk: int = 4,
    dpi: int = 150,
    max_pages: int = 200,
    owner_name: str | None = None,
) -> list[PdfChunk]:
    """Decrypt PDF in RAM, mask PII across ALL pages, and render into page chunks for parallel Vision."""
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        if doc.is_encrypted and (not password or not doc.authenticate(password)):
            raise ValueError("PDF is password-protected or password is incorrect")

        chunks: list[PdfChunk] = []
        total_pages = len(doc)
        if total_pages > max_pages:
            raise ValueError(f"PDF has {total_pages} pages, exceeding the limit of {max_pages} pages")
        scale = dpi / 72.0
        matrix = pymupdf.Matrix(scale, scale)

        for chunk_idx, start in enumerate(range(0, total_pages, pages_per_chunk)):
            end = min(start + pages_per_chunk, total_pages)
            page_nums: list[int] = []
            pngs: list[bytes] = []
            texts: list[str] = []
            for p_idx in range(start, end):
                page = doc.load_page(p_idx)
                redact_pdf_header_boxes(page, owner_name=owner_name)
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                pngs.append(pix.tobytes("png"))
                texts.append(redact_pii_text(page.get_text("text") or "", owner_name=owner_name))
                page_nums.append(p_idx + 1)

            chunks.append(
                PdfChunk(
                    chunk_index=chunk_idx,
                    page_numbers=page_nums,
                    page_pngs=pngs,
                    scrubbed_text="\n".join(texts),
                )
            )
        return chunks
    finally:
        doc.close()


def load_tabular_rows(
    file_bytes: bytes,
    *,
    file_format: str,
    max_rows: int = 50_000,
) -> tuple[list[str], list[list[str]]]:
    """Load CSV, XLSX, or XLS into normalized (headers, rows) strings."""
    if file_format == "csv":
        text = file_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        all_rows = []
        for row in reader:
            cleaned = [cell.strip() for cell in row]
            if any(cleaned):
                all_rows.append(cleaned)
                if len(all_rows) > max_rows:
                    raise ValueError(f"Spreadsheet exceeds maximum limit of {max_rows} rows")
    elif file_format == "xlsx":
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
        try:
            ws = wb.active
            all_rows = []
            for row in ws.iter_rows(values_only=True):
                vals = ["" if v is None else str(v).strip() for v in row]
                if any(vals):
                    all_rows.append(vals)
                    if len(all_rows) > max_rows:
                        raise ValueError(f"Spreadsheet exceeds maximum limit of {max_rows} rows")
        finally:
            wb.close()
    elif file_format == "xls":
        import xlrd

        wb = xlrd.open_workbook(file_contents=file_bytes)
        sheet = wb.sheet_by_index(0)
        if sheet.nrows > max_rows:
            raise ValueError(f"Spreadsheet exceeds maximum limit of {max_rows} rows")
        all_rows = []
        for r_idx in range(sheet.nrows):
            vals = [str(sheet.cell_value(r_idx, c)).strip() for c in range(sheet.ncols)]
            if any(vals):
                all_rows.append(vals)
    else:
        raise ValueError(f"Format {file_format} is not tabular")

    if not all_rows:
        return [], []

    # Locate the likely header row (first row with >= 3 non-empty columns and date/amount hints)
    header_idx = 0
    for idx, row in enumerate(all_rows[:25]):
        non_empty = [c.lower() for c in row if c]
        if len(non_empty) >= 3 and any("date" in c for c in non_empty):
            header_idx = idx
            break

    headers = all_rows[header_idx]
    body = all_rows[header_idx + 1 :]
    return headers, body
