from datetime import date

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.session import make_session_factory
from app.main import create_app
from app.models.tables import Account, Transaction, User


def test_seed_categories_and_merchant_rule_retroactive_apply(tmp_path):
    settings = Settings(
        database_path=str(tmp_path / "rules.db"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars!!",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "owner@example.com", "password": "strong-password-123"},
        )
        cats = client.get("/api/v1/categories")
        assert cats.status_code == 200
        names = {c["name"] for c in cats.json()["items"]}
        assert "Food & Dining" in names
        assert "Groceries" in names

        # Create custom category inline
        created = client.post(
            "/api/v1/categories",
            json={"name": "Dairy & Milk", "kind": "expense", "icon": "cup", "color_token": "mint"},
        )
        assert created.status_code == 201
        dairy_id = created.json()["id"]

        # Seed two uncategorized transactions for the same local vendor
        SessionLocal = make_session_factory(app.state.engine)
        with SessionLocal() as db:
            user = db.query(User).one()
            acct = Account(user_id=user.id, name="Kotak", kind="savings")
            db.add(acct)
            db.flush()
            for idx in range(2):
                db.add(
                    Transaction(
                        user_id=user.id,
                        account_id=acct.id,
                        dedup_key=f"k-{idx}",
                        txn_date=date(2026, 3, 1 + idx),
                        direction="debit",
                        amount_minor=5400,
                        txn_type="expense",
                        raw_narration="UPI/LOCAL DAIRY VENDOR/milk",
                        merchant_clean="Local Dairy Vendor",
                        upi_remark="milk",
                        needs_review=True,
                        confidence=0.3,
                    )
                )
            db.commit()

        # Creating a rule with apply_retroactive=True tags both past rows and clears needs_review
        rule_resp = client.post(
            "/api/v1/rules",
            json={
                "match_field": "merchant_clean",
                "match_type": "contains",
                "pattern": "Local Dairy Vendor",
                "category_id": dairy_id,
                "apply_retroactive": True,
            },
        )
        assert rule_resp.status_code == 201
        assert rule_resp.json()["updated_transactions"] == 2

        with SessionLocal() as db:
            rows = db.query(Transaction).all()
            assert all(r.category_id == dairy_id for r in rows)
            assert all(r.needs_review is False for r in rows)
            assert all(r.categorized_by == "rule" for r in rows)
