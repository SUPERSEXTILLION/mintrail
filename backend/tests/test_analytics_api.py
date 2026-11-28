from datetime import date

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.session import make_session_factory
from app.main import create_app
from app.models.tables import Account, Transaction, User
from app.services.categories import ensure_default_categories


def test_overview_analytics_true_spend_review_queue_and_transactions_api(tmp_path):
    settings = Settings(
        database_path=str(tmp_path / "analytics.db"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars!!",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        client.post(
            "/api/v1/auth/local/setup",
            json={"email": "owner@example.com", "password": "strong-password-123"},
        )

        SessionLocal = make_session_factory(app.state.engine)
        with SessionLocal() as db:
            user = db.query(User).one()
            cats = {c.name: c.id for c in ensure_default_categories(db, user_id=user.id)}
            kotak = Account(
                user_id=user.id,
                name="Kotak Savings",
                kind="savings",
                current_balance_minor=5000000,
            )
            sbi = Account(
                user_id=user.id,
                name="SBI Savings",
                kind="savings",
                current_balance_minor=3000000,
            )
            db.add_all([kotak, sbi])
            db.flush()

            # Income: 75k; Expense: 2k Swiggy; Refund: 500; Transfer: 20k (excluded); Investment: 10k
            db.add_all(
                [
                    Transaction(
                        user_id=user.id,
                        account_id=kotak.id,
                        dedup_key="sal-1",
                        txn_date=date(2026, 3, 1),
                        direction="credit",
                        amount_minor=7500000,
                        txn_type="income",
                        merchant_clean="Payroll",
                        category_id=cats["Salary & Payroll"],
                    ),
                    Transaction(
                        user_id=user.id,
                        account_id=kotak.id,
                        dedup_key="exp-1",
                        txn_date=date(2026, 3, 5),
                        direction="debit",
                        amount_minor=200000,
                        txn_type="expense",
                        merchant_clean="Swiggy",
                        category_id=cats["Food & Dining"],
                    ),
                    Transaction(
                        user_id=user.id,
                        account_id=kotak.id,
                        dedup_key="ref-1",
                        txn_date=date(2026, 3, 6),
                        direction="credit",
                        amount_minor=50000,
                        txn_type="refund",
                        merchant_clean="Swiggy",
                        category_id=cats["Food & Dining"],
                    ),
                    Transaction(
                        user_id=user.id,
                        account_id=kotak.id,
                        dedup_key="trf-1",
                        txn_date=date(2026, 3, 7),
                        direction="debit",
                        amount_minor=2000000,
                        txn_type="transfer",
                        merchant_clean="Self",
                        transfer_group_id="g-1",
                    ),
                    Transaction(
                        user_id=user.id,
                        account_id=sbi.id,
                        dedup_key="inv-1",
                        txn_date=date(2026, 3, 10),
                        direction="debit",
                        amount_minor=1000000,
                        txn_type="investment_flow",
                        merchant_clean="Groww SIP",
                        category_id=cats["Investments & Savings"],
                    ),
                    Transaction(
                        user_id=user.id,
                        account_id=kotak.id,
                        dedup_key="unk-1",
                        txn_date=date(2026, 3, 12),
                        direction="debit",
                        amount_minor=40000,
                        txn_type="expense",
                        merchant_clean="Neighborhood Kirana",
                        needs_review=True,
                        confidence=0.35,
                    ),
                ]
            )
            db.commit()
            groceries_id = cats["Groceries"]

        ov = client.get("/api/v1/overview?from=2026-03-01&to=2026-03-31")
        assert ov.status_code == 200
        body = ov.json()
        # True spend = 2000 + 400 - 500 refund = 1900.00 (190000 minor); transfer & investment excluded!
        assert body["kpis"]["inflow_minor"] == 7500000
        assert body["kpis"]["true_spend_minor"] == 190000
        assert body["kpis"]["investments_minor"] == 1000000
        assert body["kpis"]["net_worth_minor"] == 8000000

        # Review queue groups Neighborhood Kirana
        rq = client.get("/api/v1/review-queue")
        assert rq.status_code == 200
        groups = rq.json()["merchant_groups"]
        assert len(groups) == 1
        assert groups[0]["merchant_clean"] == "Neighborhood Kirana"

        # Resolve review group -> tags txn + creates rule
        res = client.post(
            "/api/v1/review-queue/resolve",
            json={
                "merchant_clean": "Neighborhood Kirana",
                "category_id": groceries_id,
                "save_rule": True,
            },
        )
        assert res.status_code == 200
        assert res.json()["updated_transactions"] == 1

        rq2 = client.get("/api/v1/review-queue")
        assert rq2.json()["merchant_groups"] == []

        # Transactions endpoint supports search, direction, sorting, summary & CSV export
        txns_resp = client.get("/api/v1/transactions?q=Swiggy")
        assert txns_resp.status_code == 200
        assert txns_resp.json()["total"] == 2
        assert txns_resp.json()["summary"]["debit_minor"] == 200000
        assert txns_resp.json()["summary"]["credit_minor"] == 50000

        debits_desc = client.get("/api/v1/transactions?direction=debit&sort_by=amount_desc")
        assert debits_desc.status_code == 200
        debit_amounts = [item["amount_minor"] for item in debits_desc.json()["items"]]
        assert debit_amounts == sorted(debit_amounts, reverse=True)

        # Unpaired credit transfer counts as inflow; ALL preset spans full history
        with SessionLocal() as db:
            user = db.query(User).one()
            kotak = db.query(Account).filter(Account.name == "Kotak Savings").one()
            db.add(
                Transaction(
                    user_id=user.id,
                    account_id=kotak.id,
                    dedup_key="unpaired-cr-1",
                    txn_date=date(2026, 3, 15),
                    direction="credit",
                    amount_minor=1500000,
                    txn_type="transfer",
                    merchant_clean="External Transfer In",
                    transfer_group_id=None,
                )
            )
            db.commit()

        ov_all = client.get("/api/v1/overview?range=ALL")
        assert ov_all.status_code == 200
        assert ov_all.json()["kpis"]["inflow_minor"] == 9000000
        assert ov_all.json()["range"]["from"] == "2026-03-01"
        assert ov_all.json()["range"]["to"] == "2026-03-15"

        csv_resp = client.get("/api/v1/transactions/export.csv")
        assert csv_resp.status_code == 200
        assert "Swiggy" in csv_resp.text

        # Settings model config + AI telemetry endpoint works
        cfg = client.get("/api/v1/settings")
        assert cfg.status_code == 200
        assert cfg.json()["models"]["fast"] == "gemini-4-hydrogen"
        assert cfg.json()["models"]["advisor"] == "gemini-4-neon"
