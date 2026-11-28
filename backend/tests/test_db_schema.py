from datetime import date

import pytest
from sqlalchemy.exc import IntegrityError

from app.db.session import create_db_engine, init_db, make_session_factory
from app.models.tables import Account, AuditLog, Transaction, User
from app.services.audit import record_audit, try_record_denial


def test_sqlite_schema_dedup_constraint_and_audit(tmp_path):
    engine = create_db_engine(str(tmp_path / "schema.db"))
    init_db(engine)
    SessionLocal = make_session_factory(engine)

    with SessionLocal() as db:
        user = User(email="owner@example.com", display_name="Owner")
        db.add(user)
        db.flush()

        acct = Account(
            user_id=user.id,
            name="Kotak Savings",
            kind="savings",
            institution="Kotak",
            account_mask="1187",
            current_balance_minor=4826010,
        )
        db.add(acct)
        db.flush()

        record_audit(
            db,
            user_id=user.id,
            action="account.create",
            resource_type="account",
            resource_id=str(acct.id),
            outcome="allow",
            meta={"institution": "Kotak", "token": "super-secret-must-redact"},
        )

        txn1 = Transaction(
            user_id=user.id,
            account_id=acct.id,
            dedup_key="utr:509437067104:debit:5000000",
            txn_date=date(2025, 4, 4),
            direction="debit",
            amount_minor=5000000,
            txn_type="transfer",
            raw_narration="UPI/SELF/509437067104",
        )
        db.add(txn1)
        db.commit()
        user_id = user.id
        acct_id = acct.id

    with SessionLocal() as db:
        dup = Transaction(
            user_id=user_id,
            account_id=acct_id,
            dedup_key="utr:509437067104:debit:5000000",
            txn_date=date(2025, 4, 4),
            direction="debit",
            amount_minor=5000000,
            txn_type="transfer",
            raw_narration="UPI/SELF/509437067104",
        )
        db.add(dup)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    try_record_denial(
        SessionLocal,
        action="auth.google_callback",
        resource_type="session",
        meta={"email": "intruder@example.com", "password": "secret"},
    )

    with SessionLocal() as db:
        logs = db.query(AuditLog).order_by(AuditLog.id).all()
        assert len(logs) == 2
        assert logs[0].outcome == "allow"
        assert logs[0].meta_json["token"] == "[REDACTED]"
        assert logs[1].outcome == "deny"
        assert logs[1].meta_json["password"] == "[REDACTED]"
