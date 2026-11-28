from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.tables import Account, Category, Transaction, User


def _setup_client(tmp_path: Path) -> TestClient:
    cfg = Settings(
        _env_file=None,
        database_path=str(tmp_path / "rp.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars-long-4321",
    )
    app = create_app(cfg)
    return TestClient(app)


def test_expanded_assets_and_debts_crypto_property_vehicle_mortgage(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        assert (
            client.post(
                "/api/v1/auth/local/setup",
                json={"email": "wealth@mintrail.dev", "password": "strongpassword123"},
            ).status_code
            == 200
        )

        # Crypto auto-calculates qty * unit_price_minor
        c_resp = client.post(
            "/api/v1/accounts",
            json={
                "name": "Ledger BTC Vault",
                "kind": "crypto",
                "institution": "Self-Custody",
                "metadata": {"symbol": "BTC", "quantity": 0.5, "unit_price_minor": 600000000},
            },
        )
        assert c_resp.status_code == 201
        assert c_resp.json()["current_balance_minor"] == 300000000
        assert c_resp.json()["is_liability"] is False

        # Property & Vehicle assets
        p_resp = client.post(
            "/api/v1/accounts",
            json={
                "name": "2BHK Apartment",
                "kind": "property",
                "current_balance_minor": 850000000,
                "metadata": {"location": "Bengaluru"},
            },
        )
        assert p_resp.status_code == 201

        v_resp = client.post(
            "/api/v1/accounts",
            json={
                "name": "Hyundai Creta",
                "kind": "vehicle",
                "current_balance_minor": 140000000,
                "metadata": {"make_model": "Creta SX 2024"},
            },
        )
        assert v_resp.status_code == 201

        # Mortgage auto-marked as liability
        m_resp = client.post(
            "/api/v1/accounts",
            json={
                "name": "HDFC Home Loan",
                "kind": "mortgage",
                "current_balance_minor": 400000000,
                "metadata": {"interest_rate_bps": 850},
            },
        )
        assert m_resp.status_code == 201
        assert m_resp.json()["is_liability"] is True

        summary = client.get("/api/v1/accounts").json()["summary"]
        assert summary["crypto_minor"] == 300000000
        assert summary["property_vehicle_minor"] == 990000000
        assert summary["total_assets_minor"] == 1290000000
        assert summary["total_liabilities_minor"] == 400000000
        assert summary["net_worth_minor"] == 890000000
        assert summary["debt_to_asset_pct"] == 31.0


def test_reports_sankey_net_worth_money_in_out_and_csv(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "rep@mintrail.dev", "password": "strongpassword123"},
        ).json()
        acct = client.post(
            "/api/v1/accounts",
            json={"name": "HDFC Savings", "kind": "savings", "current_balance_minor": 50000000},
        ).json()
        cats = client.get("/api/v1/categories").json()["items"]
        food = next(c for c in cats if "Food" in c["name"])
        sal = next(c for c in cats if c["kind"] == "income")

        client.post(
            "/api/v1/transactions",
            json={
                "account_id": acct["id"],
                "txn_date": "2026-10-05",
                "direction": "credit",
                "amount_minor": 10000000,
                "merchant_clean": "Acme Corp Payroll",
                "category_id": sal["id"],
            },
        )
        client.post(
            "/api/v1/transactions",
            json={
                "account_id": acct["id"],
                "txn_date": "2026-10-12",
                "direction": "debit",
                "amount_minor": 250000,
                "merchant_clean": "Swiggy",
                "category_id": food["id"],
            },
        )

        rep = client.get("/api/v1/reports/summary?from=2026-10-01&to=2026-10-31").json()
        assert rep["sankey"]["total_inflow_minor"] == 10000000
        assert rep["sankey"]["total_spend_minor"] == 250000
        assert rep["sankey"]["surplus_minor"] == 9750000
        assert len(rep["sankey"]["sub_items"]) == 1
        assert rep["sankey"]["sub_items"][0]["name"] == "Swiggy"
        assert len(rep["money_in_out"]) == 1
        assert len(rep["net_worth"]["series"]) == 1
        assert rep["balance_sheet"]["summary"]["net_worth_minor"] == 50000000

        csv_resp = client.get("/api/v1/reports/financial-statement.csv?from=2026-10-01&to=2026-10-31")
        assert csv_resp.status_code == 200
        assert "INCOME STATEMENT" in csv_resp.text
        assert "BALANCE SHEET" in csv_resp.text

        # Add Loan EMI across 2 months and confirm Total Debts decreases over time
        loan_cat = next((c for c in cats if "emi" in c["name"].lower() or "loan" in c["name"].lower()), None)
        if loan_cat is None:
            loan_cat = client.post("/api/v1/categories", json={"name": "Loan EMI", "kind": "expense"}).json()
        client.post(
            "/api/v1/transactions",
            json={
                "account_id": acct["id"],
                "txn_date": "2026-11-05",
                "direction": "debit",
                "amount_minor": 1500000,
                "merchant_clean": "HDFC Loan EMI",
                "category_id": loan_cat["id"],
            },
        )
        rep2 = client.get("/api/v1/reports/summary?from=2026-10-01&to=2026-11-30").json()
        series = rep2["net_worth"]["series"]
        assert len(series) == 2
        assert series[0]["liabilities_minor"] == 1500000
        assert series[1]["liabilities_minor"] == 0
        assert series[0]["liabilities_minor"] > series[1]["liabilities_minor"]


def test_plan_budgets_goals_and_cross_user_isolation(tmp_path: Path):
    with _setup_client(tmp_path) as client:
        u1 = client.post(
            "/api/v1/auth/local/setup",
            json={"email": "plan@mintrail.dev", "password": "strongpassword123"},
        ).json()
        acct = client.post(
            "/api/v1/accounts",
            json={"name": "Emergency FD", "kind": "fd", "current_balance_minor": 30000000},
        ).json()
        cats = client.get("/api/v1/categories").json()["items"]
        food = next(c for c in cats if "Food" in c["name"])

        # Seed foreign user category & account to verify IDOR protection
        with client.app.state.session_factory() as db:
            u2 = User(email="other@mintrail.dev", display_name="Other", password_hash="x")
            db.add(u2)
            db.flush()
            f_cat = Category(user_id=u2.id, name="Other Food", kind="expense")
            f_acct = Account(user_id=u2.id, name="Other FD", kind="fd")
            db.add_all([f_cat, f_acct])
            db.add(
                Transaction(
                    user_id=u1["id"],
                    account_id=acct["id"],
                    dedup_key="p1",
                    txn_date=date(2026, 11, 10),
                    direction="debit",
                    amount_minor=900000,
                    txn_type="expense",
                    merchant_clean="Zomato",
                    category_id=food["id"],
                )
            )
            db.commit()
            f_cat_id, f_acct_id = f_cat.id, f_acct.id

        # IDOR rejected
        assert (
            client.post(
                "/api/v1/plan/budgets",
                json={"category_id": f_cat_id, "monthly_limit_minor": 500000},
            ).status_code
            == 404
        )
        assert (
            client.post(
                "/api/v1/plan/goals",
                json={"name": "Stolen", "target_minor": 500000, "linked_account_id": f_acct_id},
            ).status_code
            == 404
        )

        # Create owned budget & linked goal
        b = client.post(
            "/api/v1/plan/budgets",
            json={"category_id": food["id"], "monthly_limit_minor": 1000000, "alert_threshold_pct": 80},
        )
        assert b.status_code == 201
        g = client.post(
            "/api/v1/plan/goals",
            json={
                "name": "Emergency Corpus",
                "target_minor": 60000000,
                "linked_account_id": acct["id"],
                "target_date": "2027-11-30",
            },
        )
        assert g.status_code == 201

        ov = client.get("/api/v1/plan/overview?month=2026-11").json()
        assert len(ov["budgets"]) == 1
        assert ov["budgets"][0]["spent_minor"] == 900000
        assert ov["budgets"][0]["status"] == "warning"
        assert len(ov["goals"]) == 1
        assert ov["goals"][0]["current_minor"] == 30000000
        assert ov["goals"][0]["pct_complete"] == 50.0
        assert ov["fire_baseline"]["current_net_worth_minor"] == 30000000

        # Cleanup endpoints
        assert client.delete(f"/api/v1/plan/budgets/{b.json()['id']}").status_code == 200
        assert client.delete(f"/api/v1/plan/goals/{g.json()['id']}").status_code == 200
