from datetime import date

from app.db.session import create_db_engine, init_db, make_session_factory
from app.models.tables import Account, EnrichmentRecord, StatementImport, Transaction, User
from app.services.reconciler import run_reconciliation


def test_reconciler_handles_transfers_cred_enrichment_ach_bounce_atm_and_portfolio_links(tmp_path):
    engine = create_db_engine(str(tmp_path / "rec.db"))
    init_db(engine)
    SessionLocal = make_session_factory(engine)

    with SessionLocal() as db:
        user = User(email="owner@example.com", display_name="Aarav Sharma")
        db.add(user)
        db.flush()

        kotak = Account(user_id=user.id, name="Kotak Savings", kind="savings", institution="Kotak")
        sbi = Account(user_id=user.id, name="SBI Savings", kind="savings", institution="SBI")
        cash = Account(user_id=user.id, name="Cash Wallet", kind="cash_wallet", institution="Cash")
        fd = Account(user_id=user.id, name="SBI Fixed Deposit", kind="fd", institution="SBI")
        gold = Account(user_id=user.id, name="Gold Savings", kind="gold", institution="Shree Sai Gold")
        db.add_all([kotak, sbi, cash, fd, gold])
        db.flush()

        imp = StatementImport(
            user_id=user.id,
            account_id=None,
            source_role="enrichment",
            provider="cred",
            file_name="cred.pdf",
            file_hash_sha256="abc123",
            file_format="pdf",
        )
        db.add(imp)
        db.flush()

        # 1. Exact UTR self-transfer Kotak -> SBI
        t_out = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="out-1",
            txn_date=date(2025, 4, 4),
            direction="debit",
            amount_minor=5000000,
            txn_type="expense",
            raw_narration="UPI/Aarav Sharma/509437067104/transfer",
            merchant_clean="Aarav Sharma",
            utr_ref="509437067104",
        )
        t_in = Transaction(
            user_id=user.id,
            account_id=sbi.id,
            dedup_key="in-1",
            txn_date=date(2025, 4, 4),
            direction="credit",
            amount_minor=5000000,
            txn_type="income",
            raw_narration="DEP TFR UPI/CR/509437067104/AARAV SHARMA",
            merchant_clean="Aarav Sharma",
            utr_ref="509437067104",
        )

        # 2. CRED Store payment with enrichment + coin-discount CC bill + failed CRED row
        t_store = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="store-1",
            txn_date=date(2026, 2, 26),
            direction="debit",
            amount_minor=39900,
            txn_type="expense",
            raw_narration="UPI/CRED Store/642307426646/Payment",
            merchant_clean="CRED Store",
        )
        t_cc = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="cc-1",
            txn_date=date(2026, 3, 31),
            direction="debit",
            amount_minor=3553200,
            txn_type="expense",
            raw_narration="UPI/CRED Club/645603179244/payment on CRED",
            merchant_clean="CRED Club",
        )

        # 3. Same-day ACH bounce reversal pair
        t_ach_dr = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="ach-dr",
            txn_date=date(2026, 2, 5),
            direction="debit",
            amount_minor=677600,
            txn_type="expense",
            payment_channel="ach",
            raw_narration="ACH D- SCLR0179940-OR5WRPI92CLEM7",
            merchant_clean="SCLR0179940",
        )
        t_ach_cr = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="ach-cr",
            txn_date=date(2026, 2, 5),
            direction="credit",
            amount_minor=677600,
            txn_type="income",
            payment_channel="ach",
            raw_narration="ACH D- SCLR0179940-OR5WRPI92CLEM7",
            merchant_clean="SCLR0179940",
        )

        # 4. ATM withdrawal
        t_atm = Transaction(
            user_id=user.id,
            account_id=sbi.id,
            dedup_key="atm-1",
            txn_date=date(2025, 6, 17),
            direction="debit",
            amount_minor=100000,
            txn_type="expense",
            payment_channel="atm",
            raw_narration="ATM WDL ATM CASH 5978 BANGALORE",
            merchant_clean="ATM Cash",
        )

        # 5. SBI TDR/STDR FD creation + Gold purchase
        t_fd = Transaction(
            user_id=user.id,
            account_id=sbi.id,
            dedup_key="fd-1",
            txn_date=date(2025, 4, 30),
            direction="debit",
            amount_minor=30000000,
            txn_type="expense",
            raw_narration="WDL TFR Debit account 38994834749 for TDR 0044043648159",
            merchant_clean="SBI TDR",
        )
        t_gold = Transaction(
            user_id=user.id,
            account_id=kotak.id,
            dedup_key="gold-1",
            txn_date=date(2025, 11, 15),
            direction="debit",
            amount_minor=1000000,
            txn_type="expense",
            raw_narration="UPI/M S SHREE SAI GOLD/568509840056/saigold",
            merchant_clean="Shree Sai Gold",
            upi_remark="saigold",
        )

        db.add_all([t_out, t_in, t_store, t_cc, t_ach_dr, t_ach_cr, t_atm, t_fd, t_gold])
        db.flush()

        # Enrichment rows (including a failed row that must never match)
        e_store = EnrichmentRecord(
            user_id=user.id,
            import_id=imp.id,
            provider="cred",
            txn_date=date(2026, 2, 26),
            amount_minor=39900,
            status="success",
            display_title="Raw Multifloral And Tulsi Honey Combo - 500gm Each",
        )
        e_cc = EnrichmentRecord(
            user_id=user.id,
            import_id=imp.id,
            provider="cred",
            txn_date=date(2026, 3, 31),
            amount_minor=3556000,  # 28 INR higher than bank debit due to CRED coins
            status="success",
            display_title="HDFC MILLENNIA 8853",
        )
        e_failed = EnrichmentRecord(
            user_id=user.id,
            import_id=imp.id,
            provider="cred",
            txn_date=date(2026, 2, 26),
            amount_minor=39900,
            status="failed",
            display_title="Failed Duplicate Attempt",
        )
        db.add_all([e_store, e_cc, e_failed])
        db.commit()

        summary = run_reconciliation(db, user_id=user.id)
        db.commit()

        db.refresh(t_out)
        db.refresh(t_in)
        db.refresh(t_store)
        db.refresh(t_cc)
        db.refresh(t_ach_dr)
        db.refresh(t_ach_cr)
        db.refresh(t_atm)
        db.refresh(t_fd)
        db.refresh(t_gold)
        db.refresh(e_failed)

        assert summary.transfers_paired == 1
        assert t_out.txn_type == "transfer"
        assert t_in.txn_type == "transfer"
        assert t_out.transfer_group_id is not None
        assert t_out.transfer_group_id == t_in.transfer_group_id

        assert t_store.enrichment_title == "Raw Multifloral And Tulsi Honey Combo - 500gm Each"
        assert t_cc.enrichment_title == "HDFC MILLENNIA 8853"
        assert e_failed.matched_transaction_id is None

        assert t_ach_dr.txn_type == "transfer"
        assert t_ach_cr.txn_type == "transfer"
        assert t_ach_dr.transfer_group_id == t_ach_cr.transfer_group_id

        assert t_atm.txn_type == "cash_withdrawal"
        assert t_atm.linked_asset_account_id == cash.id

        assert t_fd.txn_type == "investment_flow"
        assert t_fd.suggested_asset_account_id == fd.id
        assert t_gold.suggested_asset_account_id == gold.id
