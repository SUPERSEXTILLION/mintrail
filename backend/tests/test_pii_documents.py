import pymupdf

from app.core.documents import chunk_pdf_pages, load_tabular_rows
from app.core.pii import redact_pii_text


def test_pii_scrubber_masks_email_phone_account_and_cif_preserving_last4():
    raw = (
        "Email: owner.person@gmail.com\n"
        "Phone: +91 9876543210\n"
        "Account Number: 50100456204236\n"
        "CIF Number: 90470171990\n"
        "CKYC Number: 30016711534774\n"
        "UPI/SWIGGY/556001796164/dinner 450.00\n"
    )
    cleaned = redact_pii_text(raw)
    assert "owner.person@gmail.com" not in cleaned
    assert "9876543210" not in cleaned
    assert "50100456204236" not in cleaned
    assert "4236" in cleaned  # last-4 mask retained
    assert "90470171990" not in cleaned
    assert "30016711534774" not in cleaned
    assert "SWIGGY" in cleaned


def test_pdf_password_decrypt_and_chunking_in_ram(tmp_path):
    doc = pymupdf.open()
    for i in range(7):
        page = doc.new_page()
        page.insert_text((72, 72), f"Statement Page {i + 1}\n04/04/2025 SWIGGY 250.00")
    pdf_bytes = doc.tobytes(
        encryption=pymupdf.PDF_ENCRYPT_AES_256,
        user_pw="secret123",
        owner_pw="owner123",
    )
    doc.close()

    chunks = chunk_pdf_pages(pdf_bytes, password="secret123", pages_per_chunk=3)
    assert len(chunks) == 3
    assert chunks[0].page_numbers == [1, 2, 3]
    assert chunks[1].page_numbers == [4, 5, 6]
    assert chunks[2].page_numbers == [7]
    assert len(chunks[0].page_pngs) == 3


def test_tabular_csv_loader():
    csv_bytes = b"Date,Narration,Withdrawal,Deposit,Balance\n04/04/2025,Swiggy Food,175.00,,9825.00\n"
    headers, rows = load_tabular_rows(csv_bytes, file_format="csv")
    assert headers == ["Date", "Narration", "Withdrawal", "Deposit", "Balance"]
    assert len(rows) == 1
    assert rows[0][1] == "Swiggy Food"
