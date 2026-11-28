from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import neutralize_csv_cell, sanitize_upload_filename, validate_regex_pattern
from app.core.storage import LocalFileStorage
from app.main import create_app
from app.models.tables import Account, Category, Transaction, User


def _make_settings(tmp_path: Path, **overrides) -> Settings:
    defaults = dict(
        database_path=str(tmp_path / "sec.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars-long-1234",
        rate_limit_enabled=True,
    )
    defaults.update(overrides)
    return Settings(**defaults)


def test_production_rejects_default_session_secret(tmp_path: Path):
    cfg = Settings(
        _env_file=None,
        app_env="production",
        database_path=str(tmp_path / "prod.db"),
        local_storage_dir=str(tmp_path / "uploads"),
    )
    with pytest.raises(RuntimeError, match="SESSION_SECRET"):
        create_app(cfg)


def test_local_storage_blocks_path_traversal(tmp_path: Path):
    storage = LocalFileStorage(str(tmp_path / "uploads"))
    with pytest.raises(ValueError, match="escapes"):
        storage.save(key="../../evil.txt", data=b"pwn")

    outside = tmp_path / "outside.txt"
    outside.write_text("keep-me")
    with pytest.raises(ValueError, match="outside"):
        storage.delete(uri=str(outside))
    assert outside.exists()


def test_filename_sanitization_and_csv_formula_neutralization():
    assert sanitize_upload_filename("../../etc/passwd") == "passwd"
    assert sanitize_upload_filename("..\\..\\secret.pdf") == "secret.pdf"
    assert sanitize_upload_filename("  ") == "statement.pdf"

    assert neutralize_csv_cell("=CMD|' /C calc'!A0").startswith("'")
    assert neutralize_csv_cell("+SUM(A1:A2)").startswith("'")
    assert neutralize_csv_cell("-1+1").startswith("'")
    assert neutralize_csv_cell("@SUM(1,2)").startswith("'")
    assert neutralize_csv_cell("Swiggy Instamart") == "Swiggy Instamart"


def test_regex_redos_validation():
    with pytest.raises(ValueError, match="nested quantifiers"):
        validate_regex_pattern("(a+)+$")
    with pytest.raises(ValueError, match="maximum length"):
        validate_regex_pattern("a" * 200)
    validate_regex_pattern("^swiggy|zomato$")


def test_security_headers_and_spa_traversal_blocked(tmp_path: Path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html>SPA</html>")
    secret = tmp_path / "secret.txt"
    secret.write_text("TOP_SECRET_DATA")

    app = create_app(_make_settings(tmp_path, web_dist_dir=str(dist)))
    with TestClient(app) as client:
        r = client.get("/api/v1/health")
        assert r.status_code == 200
        assert r.headers["x-content-type-options"] == "nosniff"
        assert r.headers["x-frame-options"] == "DENY"
        assert "content-security-policy" in r.headers

        # Even if a path tries to escape web_dist_dir, it must never serve outside files
        r2 = client.get("/..%2Fsecret.txt")
        assert "TOP_SECRET_DATA" not in r2.text


def test_cross_user_fk_idor_and_csv_sanitization_and_cash_withdrawal_toggle(tmp_path: Path):
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        # Setup User 1 via local auth
        res = client.post(
            "/api/v1/auth/local/setup",
            json={"email": "owner@example.com", "password": "strongpassword123", "display_name": "Owner"},
        )
        assert res.status_code == 200
        user1_id = res.json()["id"]

        # Seed User 2 with a foreign category & account directly in DB
        with app.state.session_factory() as db:
            u2 = User(email="other@example.com", display_name="Other", password_hash="x")
            db.add(u2)
            db.flush()
            foreign_cat = Category(user_id=u2.id, name="Foreign Secret Cat", kind="expense")
            foreign_acct = Account(user_id=u2.id, name="Foreign Vault", kind="savings")
            db.add_all([foreign_cat, foreign_acct])

            u1_acct = Account(user_id=user1_id, name="HDFC Savings", kind="savings")
            db.add(u1_acct)
            db.flush()

            txn = Transaction(
                user_id=user1_id,
                account_id=u1_acct.id,
                dedup_key="k1",
                txn_date=date(2026, 11, 10),
                direction="debit",
                amount_minor=50000,
                txn_type="expense",
                merchant_clean="=HYPERLINK(\"http://evil\",\"click\")",
                needs_review=True,
            )
            atm_txn = Transaction(
                user_id=user1_id,
                account_id=u1_acct.id,
                dedup_key="k2",
                txn_date=date(2026, 11, 11),
                direction="debit",
                amount_minor=200000,
                txn_type="cash_withdrawal",
                merchant_clean="ATM Withdrawal",
            )
            db.add_all([txn, atm_txn])
            db.commit()
            foreign_cat_id = foreign_cat.id
            foreign_acct_id = foreign_acct.id
            txn_id = txn.id
            u1_acct_id = u1_acct.id

        # 1. Cross-user FK IDOR attempts must all be rejected with 404
        assert (
            client.post(
                "/api/v1/categories",
                json={"name": "Subcat", "kind": "expense", "parent_id": foreign_cat_id},
            ).status_code
            == 404
        )
        assert (
            client.post(
                "/api/v1/rules",
                json={"pattern": "test", "category_id": foreign_cat_id},
            ).status_code
            == 404
        )
        assert (
            client.post(
                "/api/v1/rules",
                json={"pattern": "test", "linked_asset_account_id": foreign_acct_id},
            ).status_code
            == 404
        )
        assert (
            client.patch(
                f"/api/v1/transactions/{txn_id}",
                json={"category_id": foreign_cat_id},
            ).status_code
            == 404
        )
        assert (
            client.post(
                "/api/v1/review-queue/resolve",
                json={
                    "merchant_clean": '=HYPERLINK("http://evil","click")',
                    "category_id": foreign_cat_id,
                },
            ).status_code
            == 404
        )

        # 2. Unsafe regex rule is rejected with 400
        assert (
            client.post(
                "/api/v1/rules",
                json={"pattern": "(a+)+", "match_type": "regex"},
            ).status_code
            == 400
        )

        # 3. CSV export neutralizes leading '=' formula
        csv_resp = client.get("/api/v1/transactions/export.csv")
        assert csv_resp.status_code == 200
        assert "'=HYPERLINK" in csv_resp.text

        # 4. Upload size limit (413) & invalid PDF magic bytes (400)
        bad_pdf = client.post(
            "/api/v1/imports/upload",
            data={"account_id": str(u1_acct_id), "source_role": "canonical_ledger"},
            files={"file": ("fake.pdf", b"not-a-pdf-header", "application/pdf")},
        )
        assert bad_pdf.status_code == 400

        # 5. cash_withdrawal_as_expense setting is respected in Overview analytics
        ov_off = client.get("/api/v1/overview?from=2026-11-01&to=2026-11-30").json()
        assert ov_off["kpis"]["true_spend_minor"] == 50000
        assert ov_off["kpis"]["cash_withdrawals_minor"] == 200000

        assert client.patch("/api/v1/settings", json={"cash_withdrawal_as_expense": True}).status_code == 200
        ov_on = client.get("/api/v1/overview?from=2026-11-01&to=2026-11-30").json()
        assert ov_on["kpis"]["true_spend_minor"] == 250000


def test_upload_enforces_max_size_413(tmp_path: Path):
    app = create_app(_make_settings(tmp_path, max_upload_bytes=2048))
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/auth/local/setup",
            json={"email": "size@example.com", "password": "strongpassword123"},
        )
        assert res.status_code == 200
        acct = client.post("/api/v1/accounts", json={"name": "Checking", "kind": "savings"}).json()
        oversized = b"%PDF-1.4\n" + (b"0" * 4096)
        resp = client.post(
            "/api/v1/imports/upload",
            data={"account_id": str(acct["id"]), "source_role": "canonical_ledger"},
            files={"file": ("huge.pdf", oversized, "application/pdf")},
        )
        assert resp.status_code == 413


def test_login_rate_limiter_returns_429(tmp_path: Path):
    app = create_app(_make_settings(tmp_path, rate_limit_enabled=True))
    with TestClient(app) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "rl@example.com", "password": "strongpassword123"},
        )
        statuses = [
            client.post(
                "/api/v1/auth/local/login",
                json={"email": "rl@example.com", "password": "wrongpassword"},
            ).status_code
            for _ in range(21)
        ]
        assert statuses[:20] == [401] * 20
        assert statuses[20] == 429
