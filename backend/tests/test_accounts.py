from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _make_client(tmp_path) -> TestClient:
    settings = Settings(
        database_path=str(tmp_path / "accounts.db"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars!!",
    )
    app = create_app(settings)
    client = TestClient(app)
    client.__enter__()
    resp = client.post(
        "/api/v1/auth/local/setup",
        json={"email": "owner@example.com", "password": "strong-password-123", "display_name": "Owner"},
    )
    assert resp.status_code == 200
    return client


def test_accounts_crud_all_wealth_kinds_and_net_worth(tmp_path):
    client = _make_client(tmp_path)
    try:
        # Savings account
        r1 = client.post(
            "/api/v1/accounts",
            json={
                "name": "Kotak Savings",
                "kind": "savings",
                "institution": "Kotak Mahindra Bank",
                "account_mask": "1187",
                "current_balance_minor": 4826010,
            },
        )
        assert r1.status_code == 201
        kotak_id = r1.json()["id"]

        # FD with maturity metadata
        r2 = client.post(
            "/api/v1/accounts",
            json={
                "name": "SBI Fixed Deposit",
                "kind": "fd",
                "institution": "SBI",
                "current_balance_minor": 30000000,
                "metadata": {
                    "principal_minor": 30000000,
                    "interest_rate_bps": 710,
                    "start_date": "2025-04-30",
                    "maturity_date": "2026-04-30",
                },
            },
        )
        assert r2.status_code == 201
        assert r2.json()["metadata"]["interest_rate_bps"] == 710

        # Gold with weight x rate auto balance computation
        r3 = client.post(
            "/api/v1/accounts",
            json={
                "name": "24K Gold Coins",
                "kind": "gold",
                "institution": "Offline Vault",
                "metadata": {
                    "weight_grams": 20.0,
                    "purity_karat": 24,
                    "manual_rate_per_gram_minor": 750000,
                    "storage_location": "physical",
                },
            },
        )
        assert r3.status_code == 201
        assert r3.json()["current_balance_minor"] == 15000000

        # Chit fund
        r4 = client.post(
            "/api/v1/accounts",
            json={
                "name": "Neighborhood Chit",
                "kind": "chit",
                "institution": "Local Group",
                "current_balance_minor": 6000000,
                "metadata": {
                    "total_pot_minor": 12000000,
                    "monthly_installment_minor": 600000,
                    "tenure_months": 20,
                    "paid_months": 10,
                },
            },
        )
        assert r4.status_code == 201

        # Loan (liability)
        r5 = client.post(
            "/api/v1/accounts",
            json={
                "name": "Education Loan",
                "kind": "loan",
                "institution": "HDFC",
                "current_balance_minor": 10000000,
                "metadata": {
                    "principal_minor": 15000000,
                    "outstanding_minor": 10000000,
                    "emi_minor": 677600,
                    "interest_rate_bps": 950,
                },
            },
        )
        assert r5.status_code == 201
        assert r5.json()["is_liability"] is True

        # List accounts and verify net worth summary
        listed = client.get("/api/v1/accounts")
        assert listed.status_code == 200
        body = listed.json()
        assert body["summary"]["total_assets_minor"] == 4826010 + 30000000 + 15000000 + 6000000
        assert body["summary"]["total_liabilities_minor"] == 10000000
        assert body["summary"]["net_worth_minor"] == body["summary"]["total_assets_minor"] - 10000000

        # Valuation update records history and updates balance
        val = client.post(
            f"/api/v1/accounts/{kotak_id}/valuations",
            json={"as_of_date": "2026-03-31", "value_minor": 5000000, "notes": "FY close"},
        )
        assert val.status_code == 201
        updated = client.get(f"/api/v1/accounts/{kotak_id}").json()
        assert updated["current_balance_minor"] == 5000000
        assert len(updated["valuations"]) >= 1
    finally:
        client.__exit__(None, None, None)
