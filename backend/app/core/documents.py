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


def chunk_pdf_pages(
    pdf_bytes: bytes,
    *,
    password: str | None = None,
    pages_per_chunk: int = 4,
    dpi: int = 150,
) -> list[PdfChunk]:
    """Decrypt PDF in RAM, mask page-1 PII, and render into page chunks for parallel Gemini Vision."""
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        if doc.is_encrypted and (not password or not doc.authenticate(password)):
            raise ValueError("PDF is password-protected or password is incorrect")

        chunks: list[PdfChunk] = []
        total_pages = len(doc)
        scale = dpi / 72.0
        matrix = pymupdf.Matrix(scale, scale)

        for chunk_idx, start in enumerate(range(0, total_pages, pages_per_chunk)):
            end = min(start + pages_per_chunk, total_pages)
            page_nums: list[int] = []
            pngs: list[bytes] = []
            texts: list[str] = []
            for p_idx in range(start, end):
                page = doc.load_page(p_idx)
                if p_idx == 0:
                    redact_pdf_header_boxes(page)
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                pngs.append(pix.tobytes("png"))
                texts.append(redact_pii_text(page.get_text("text") or ""))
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


def load_tabular_rows(file_bytes: bytes, *, file_format: str) -> tuple[list[str], list[list[str]]]:
    """Load CSV, XLSX, or XLS into normalized (headers, rows) strings."""
    if file_format == "csv":
        text = file_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        all_rows = [[cell.strip() for cell in row] for row in reader if any(c.strip() for c in row)]
    elif file_format == "xlsx":
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
        ws = wb.active
        all_rows = []
        for row in ws.iter_rows(values_only=True):
            vals = ["" if v is None else str(v).strip() for v in row]
            if any(vals):
                all_rows.append(vals)
        wb.close()
    elif file_format == "xls":
        import xlrd

        wb = xlrd.open_workbook(file_contents=file_bytes)
        sheet = wb.sheet_by_index(0)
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
