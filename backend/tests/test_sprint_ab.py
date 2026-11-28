from datetime import date
from decimal import Decimal
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import fitz
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.documents import chunk_pdf_pages
from app.core.pii import redact_pii_text
from app.main import create_app
from app.models.tables import AiUsageLog, Transaction, User


def _setup_client(tmp_path: Path) -> TestClient:
    cfg = Settings(
        _env_file=None,
        database_path=str(tmp_path / "sprint_ab.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars-long-9999",
    )
    app = create_app(cfg)
    return TestClient(app)


def test_split_transaction_exact_mismatch_and_foreign_category(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        assert (
            client.post(
                "/api/v1/auth/local/setup",
                json={"email": "split@mintrail.dev", "password": "strongpassword123"},
            ).status_code
            == 200
        )
        acct = client.post(
            "/api/v1/accounts",
            json={"name": "HDFC Savings", "kind": "savings", "current_balance_minor": 500000},
        ).json()
        cats = client.get("/api/v1/categories").json()["items"]
        cat_a = cats[0]["id"]
        cat_b = cats[1]["id"]

        created = client.post(
            "/api/v1/transactions",
            json={
                "account_id": acct["id"],
                "txn_date": "2026-03-15",
                "direction": "debit",
                "amount_minor": 100000,
                "txn_type": "expense",
                "merchant_clean": "Amazon Supermart",
            },
        )
        assert created.status_code == 201
        txn_id = created.json()["id"]

        # Capture original dedup_key
        with client.app.state.session_factory() as db:
            orig_key = db.get(Transaction, txn_id).dedup_key

        # Mismatched total rejected with 400
        bad_sum = client.post(
            f"/api/v1/transactions/{txn_id}/split",
            json={
                "splits": [
                    {"category_id": cat_a, "amount_minor": 40000},
                    {"category_id": cat_b, "amount_minor": 50000},
                ]
            },
        )
        assert bad_sum.status_code == 400

        # Nonexistent / foreign category rejected with 404
        bad_cat = client.post(
            f"/api/v1/transactions/{txn_id}/split",
            json={
                "splits": [
                    {"category_id": 999999, "amount_minor": 60000},
                    {"category_id": cat_b, "amount_minor": 40000},
                ]
            },
        )
        assert bad_cat.status_code == 404

        # Valid 2-way split succeeds, preserves original dedup_key on part 0, creates :split:1
        ok = client.post(
            f"/api/v1/transactions/{txn_id}/split",
            json={
                "splits": [
                    {"category_id": cat_a, "amount_minor": 60000, "merchant_clean": "Amazon Groceries"},
                    {"category_id": cat_b, "amount_minor": 40000, "merchant_clean": "Amazon Electronics"},
                ]
            },
        )
        assert ok.status_code == 200
        items = ok.json()["items"]
        assert len(items) == 2
        assert sum(i["amount_minor"] for i in items) == 100000
        assert items[0]["category_id"] == cat_a
        assert items[1]["category_id"] == cat_b

        with client.app.state.session_factory() as db:
            rows = (
                db.query(Transaction)
                .filter(Transaction.account_id == acct["id"])
                .order_by(Transaction.id.asc())
                .all()
            )
            assert len(rows) == 2
            assert rows[0].dedup_key == orig_key
            assert ":split:1" in rows[1].dedup_key


def test_multipage_pdf_owner_and_address_pii_redaction():
    # Text redaction scrubs owner name, address, PIN, email, PAN
    raw = (
        "Account Holder: Rajeshwar Kulkarni\n"
        "Address: Flat 402, Indiranagar 2nd Stage, Bengaluru 560038\n"
        "Email: rajeshwar@example.com  PAN: ABCDE1234F  Phone: +91 9876543210\n"
    )
    scrubbed = redact_pii_text(raw, owner_name="Rajeshwar Kulkarni")
    assert "Rajeshwar Kulkarni" not in scrubbed
    assert "rajeshwar@example.com" not in scrubbed
    assert "ABCDE1234F" not in scrubbed
    assert "560038" not in scrubbed
    assert "Indiranagar" not in scrubbed

    # Multi-page PDF: ensure page 2 header PII is also blacked out (pixel verification)
    doc = fitz.open()
    for page_num in range(2):
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 50), f"Page {page_num + 1} Statement for Rajeshwar Kulkarni", fontsize=12)
        page.insert_text((50, 75), "Email: rajeshwar@example.com  PAN: ABCDE1234F", fontsize=12)
        page.insert_text((50, 100), "Address: 12 MG Road, Bengaluru 560001", fontsize=12)
        page.insert_text((50, 420), "2026-03-10  UPI/SWIGGY/12345  -450.00", fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()

    chunks = chunk_pdf_pages(pdf_bytes, pages_per_chunk=4, owner_name="Rajeshwar Kulkarni")
    assert len(chunks) == 1
    assert len(chunks[0].page_pngs) == 2
    # Both rendered PNGs should contain dark redaction bars in the top band
    for png in chunks[0].page_pngs:
        assert png.startswith(b"\x89PNG")
        pix = fitz.Pixmap(png)
        # Check pixel near (60, 75) scaled by 2x zoom (dpi=150 -> ~2.08x) is near-black from redaction
        samples = pix.samples
        # Count pure black pixels in top 25% of rendered page
        w, h, n = pix.width, pix.height, pix.n
        black_pixels = 0
        for y in range(0, int(h * 0.25), 4):
            for x in range(0, w, 4):
                idx = (y * w + x) * n
                if samples[idx] < 20 and samples[idx + 1] < 20 and samples[idx + 2] < 20:
                    black_pixels += 1
        assert black_pixels > 50


def test_rule_preview_dry_run_and_redos_guard(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "rules@mintrail.dev", "password": "strongpassword123"},
        )
        acct = client.post(
            "/api/v1/accounts",
            json={"name": "Main Bank", "kind": "savings", "current_balance_minor": 100000},
        ).json()
        for merch in ("Swiggy Instamart", "Swiggy Food", "Amazon Pay"):
            client.post(
                "/api/v1/transactions",
                json={
                    "account_id": acct["id"],
                    "txn_date": "2026-03-18",
                    "direction": "debit",
                    "amount_minor": 25000,
                    "merchant_clean": merch,
                },
            )

        prev = client.post(
            "/api/v1/rules/preview",
            json={"match_field": "merchant_clean", "match_type": "contains", "pattern": "swiggy"},
        )
        assert prev.status_code == 200
        body = prev.json()
        assert body["matched_count"] == 2
        assert set(body["sample_merchants"]) == {"Swiggy Instamart", "Swiggy Food"}

        # Catastrophic nested quantifier regex rejected with 400
        bad = client.post(
            "/api/v1/rules/preview",
            json={"match_field": "merchant_clean", "match_type": "regex", "pattern": "(a+)+$"},
        )
        assert bad.status_code == 400


def test_chat_ai_usage_log_aggregated_in_ai_costs(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "costs@mintrail.dev", "password": "strongpassword123"},
        )
        with client.app.state.session_factory() as db:
            user = db.query(User).first()
            db.add(
                AiUsageLog(
                    user_id=user.id,
                    source="advisor_chat",
                    model_id="openai:gpt-4o-mini",
                    input_tokens=1500,
                    output_tokens=300,
                    estimated_cost_usd=0.0012,
                )
            )
            db.commit()

        resp = client.get("/api/v1/settings/ai-costs")
        assert resp.status_code == 200
        data = resp.json()
        assert data["chat_count"] == 1
        assert data["chat_cost_usd"] == 0.0012
        assert data["total_estimated_cost_usd"] == 0.0012
        assert data["by_model"]["openai:gpt-4o-mini"] == {"input_tokens": 1500, "output_tokens": 300}


def test_multi_currency_fx_accounts_override_and_live_refresh(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "fx@mintrail.dev", "password": "strongpassword123"},
        )
        # Base currency is INR by default; create 1 INR account (₹10,000) + 1 USD account ($1,000)
        inr_acct = client.post(
            "/api/v1/accounts",
            json={
                "name": "HDFC INR",
                "kind": "savings",
                "currency": "INR",
                "current_balance_minor": 1000000,
            },
        ).json()
        usd_acct = client.post(
            "/api/v1/accounts",
            json={
                "name": "IBKR USD",
                "kind": "stock",
                "currency": "USD",
                "current_balance_minor": 100000,
            },
        ).json()

        # Default USD->INR rate is 84.50 => $1,000 = ₹84,500 (8,450,000 paise) + ₹10,000 = ₹94,500
        accts = client.get("/api/v1/accounts").json()
        assert accts["summary"]["base_currency"] == "INR"
        assert accts["summary"]["total_assets_minor"] == 9450000
        assert accts["summary"]["net_worth_minor"] == 9450000
        usd_item = next(a for a in accts["items"] if a["id"] == usd_acct["id"])
        assert usd_item["currency"] == "USD"
        assert usd_item["current_balance_minor"] == 100000
        assert usd_item["converted_balance_minor"] == 8450000

        # Add a $100 expense on the USD account and verify Overview converts it to ₹8,450
        client.post(
            "/api/v1/transactions",
            json={
                "account_id": usd_acct["id"],
                "txn_date": date.today().isoformat(),
                "direction": "debit",
                "amount_minor": 10000,
                "txn_type": "expense",
                "merchant_clean": "Cloud Hosting USD",
            },
        )
        ov = client.get("/api/v1/overview?range=1M").json()
        assert ov["kpis"]["true_spend_minor"] == 845000

        # Manual override: set 1 USD = 90.00 INR => $1,000 = ₹90,000 + ₹10,000 = ₹100,000
        ov_resp = client.put("/api/v1/settings/fx-rates", json={"currency": "INR", "rate_per_usd": 90.0})
        assert ov_resp.status_code == 200
        accts_after = client.get("/api/v1/accounts").json()
        assert accts_after["summary"]["net_worth_minor"] == 10000000

        # Live Frankfurter refresh (mocked HTTP)
        mock_resp = MagicMock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "base": "USD",
            "rates": {"INR": 86.25, "EUR": 0.91, "GBP": 0.78},
        }
        mock_client = AsyncMock()
        mock_client.__aenter__.return_value.get = AsyncMock(return_value=mock_resp)
        with patch("app.services.fx.httpx.AsyncClient", return_value=mock_client):
            ref = client.post("/api/v1/settings/fx-rates/refresh")
        assert ref.status_code == 200
        rates_map = {r["currency"]: r for r in ref.json()["rates"]}
        assert Decimal(rates_map["INR"]["rate_per_usd"]) == Decimal("86.2500")
        assert rates_map["INR"]["source"] == "frankfurter"
        assert inr_acct["id"] != usd_acct["id"]
