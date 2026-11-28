from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.agents.gateway import (
    LLMGateway,
    detect_active_provider,
    estimate_cost_usd,
    parse_model_spec,
    resolve_model_tiers,
)
from app.agents.ingestion_graph import IngestionDependencies, run_statement_ingestion
from app.core.config import Settings
from app.db.session import create_db_engine, init_db, make_session_factory
from app.main import create_app
from app.models.tables import Account, Transaction, User


def test_parse_model_spec_preserves_ollama_tags_and_aliases():
    assert parse_model_spec("ollama:qwen2.5vl:7b") == ("ollama", "qwen2.5vl:7b")
    assert parse_model_spec("vertex:gemini-4-argon") == ("vertex_ai", "gemini-4-argon")
    assert parse_model_spec("openai:gpt-4o-mini") == ("openai", "gpt-4o-mini")
    assert parse_model_spec("anthropic:claude-sonnet-4-5") == ("anthropic", "claude-sonnet-4-5")
    assert parse_model_spec("openrouter:meta-llama/llama-3.3-70b-instruct") == (
        "openrouter",
        "meta-llama/llama-3.3-70b-instruct",
    )
    assert parse_model_spec("qwen3:8b", default_provider="ollama") == ("ollama", "qwen3:8b")
    assert parse_model_spec("none") == ("none", "")


def test_auto_provider_detection_and_default_tiers():
    offline_cfg = Settings(_env_file=None)
    assert detect_active_provider(offline_cfg) == "none"

    openai_cfg = Settings(_env_file=None, openai_api_key="sk-test")
    assert detect_active_provider(openai_cfg) == "openai"
    assert resolve_model_tiers(openai_cfg)["fast"] == "openai:gpt-4o-mini"

    ollama_cfg = Settings(_env_file=None, llm_provider="ollama")
    assert detect_active_provider(ollama_cfg) == "ollama"
    assert resolve_model_tiers(ollama_cfg)["vision"] == "ollama:qwen2.5vl:7b"

    # Mixed provider overrides via Settings UI
    mixed = resolve_model_tiers(
        openai_cfg,
        {"provider": "ollama", "fast": "ollama:qwen3:8b", "vision": "openai:gpt-4o"},
    )
    assert mixed["fast"] == "ollama:qwen3:8b"
    assert mixed["vision"] == "openai:gpt-4o"

    # Local Ollama pricing is $0
    assert estimate_cost_usd("ollama:qwen3:8b", 100_000, 50_000) == 0.0


def test_gateway_builds_all_provider_chat_models():
    cfg = Settings(
        _env_file=None,
        gcp_project_id="demo-project",
        google_api_key="AIza-dummy",
        openai_api_key="sk-dummy",
        anthropic_api_key="sk-ant-dummy",
        ollama_base_url="http://localhost:11434",
        llm_base_url="https://openrouter.ai/api/v1",
        llm_api_key="sk-or-dummy",
    )
    gw = LLMGateway(cfg)
    assert type(gw.build_chat_model("google_genai:gemini-2.5-flash")).__name__ == "ChatGoogleGenerativeAI"
    assert type(gw.build_chat_model("openai:gpt-4o-mini")).__name__ == "ChatOpenAI"
    assert type(gw.build_chat_model("anthropic:claude-haiku-4-5")).__name__ == "ChatAnthropic"
    assert type(gw.build_chat_model("ollama:qwen3:8b")).__name__ == "ChatOllama"
    assert (
        type(gw.build_chat_model("openai_compatible:meta-llama/llama-3.3-70b")).__name__ == "ChatOpenAI"
    )


@pytest.mark.asyncio
async def test_offline_csv_ingestion_succeeds_without_any_ai_credentials(tmp_path: Path):
    cfg = Settings(
        _env_file=None,
        database_path=str(tmp_path / "offline.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        llm_provider="none",
    )
    engine = create_db_engine(cfg.database_path)
    init_db(engine)
    sf = make_session_factory(engine)

    with sf() as db:
        u = User(email="offline@example.com", display_name="Offline User")
        db.add(u)
        db.flush()
        acct = Account(user_id=u.id, name="HDFC", kind="savings")
        db.add(acct)
        db.commit()
        user_id, acct_id = u.id, acct.id

    csv_bytes = (
        b"Date,Narration,Debit,Credit,Balance\n"
        b"2026-10-01,UPI/SWIGGY/lunch,450.00,,10000.00\n"
        b"2026-10-02,SALARY CREDIT,,50000.00,60000.00\n"
    )

    deps = IngestionDependencies(settings=cfg, session_factory=sf)
    await run_statement_ingestion(
        deps=deps,
        user_id=user_id,
        account_id=acct_id,
        source_role="canonical_ledger",
        file_name="hdfc_oct.csv",
        file_bytes=csv_bytes,
    )

    with sf() as db:
        txns = db.query(Transaction).filter(Transaction.user_id == user_id).all()
        assert len(txns) == 2
        assert all(t.categorized_by == "offline" for t in txns)
        assert all(t.needs_review is True for t in txns)

    engine.dispose()


def test_manual_transaction_crud_settings_provider_switch_and_lossless_backup_restore(tmp_path: Path):
    cfg = Settings(
        _env_file=None,
        database_path=str(tmp_path / "phase1.db"),
        local_storage_dir=str(tmp_path / "uploads"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars-long-9999",
    )
    app = create_app(cfg)
    with TestClient(app) as client:
        assert (
            client.post(
                "/api/v1/auth/local/setup",
                json={"email": "owner@mintrail.dev", "password": "strongpassword123"},
            ).status_code
            == 200
        )

        # Switch AI provider to Ollama in Settings UI API
        patch_s = client.patch(
            "/api/v1/settings",
            json={
                "llm_provider": "ollama",
                "llm_base_url": "http://localhost:11434",
                "models": {"fast": "ollama:qwen3:8b", "vision": "ollama:qwen2.5vl:7b"},
            },
        )
        assert patch_s.status_code == 200
        s_body = patch_s.json()
        assert s_body["active_provider"] == "ollama"
        assert s_body["ai_configured"] is True
        assert s_body["models"]["fast"] == "ollama:qwen3:8b"

        # Create account + manual transaction
        acct = client.post("/api/v1/accounts", json={"name": "Cash Wallet", "kind": "cash_wallet"}).json()
        created = client.post(
            "/api/v1/transactions",
            json={
                "account_id": acct["id"],
                "txn_date": "2026-11-15",
                "direction": "debit",
                "amount_minor": 35000,
                "merchant_clean": "Local Bakery",
                "notes": "Morning coffee & bread",
            },
        )
        assert created.status_code == 201
        txn_id = created.json()["id"]
        assert created.json()["notes"] == "Morning coffee & bread"

        # Export lossless v2 JSON backup
        backup = client.get("/api/v1/settings/backup.json").json()
        assert backup["schema_version"] == 2
        assert len(backup["transactions"]) == 1
        assert backup["transactions"][0]["notes"] == "Morning coffee & bread"
        assert backup["transactions"][0]["raw_narration"] == "Local Bakery"

        # Delete transaction then restore from backup JSON
        assert client.delete(f"/api/v1/transactions/{txn_id}").status_code == 200
        assert client.get("/api/v1/transactions").json()["total"] == 0

        restored = client.post("/api/v1/settings/restore.json", json=backup)
        assert restored.status_code == 200
        assert restored.json()["restored"]["transactions"] == 1
        txns_after = client.get("/api/v1/transactions").json()
        assert txns_after["total"] == 1
        assert txns_after["items"][0]["notes"] == "Morning coffee & bread"
