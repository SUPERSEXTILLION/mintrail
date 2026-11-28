import pytest

from app.agents.models import GeminiClient


def test_gemini_client_uses_vertex_ai_adc_without_api_key(monkeypatch):
    captured: dict = {}

    class FakeClient:
        def __init__(self, **kwargs):
            captured.update(kwargs)

    import google.genai as genai_mod

    monkeypatch.setattr(genai_mod, "Client", FakeClient)

    client = GeminiClient(project_id="my-gcp-project", location="asia-south1")
    client._get_client()

    assert captured == {
        "vertexai": True,
        "project": "my-gcp-project",
        "location": "asia-south1",
    }
    assert "api_key" not in captured


def test_gemini_client_requires_gcp_project_id():
    client = GeminiClient(project_id="")
    with pytest.raises(RuntimeError, match="GCP_PROJECT_ID"):
        client._get_client()


def test_settings_resolves_repo_root_env_file():
    from pathlib import Path

    from app.core.config import _REPO_ROOT

    assert (_REPO_ROOT / ".env.example").is_file()
    assert Path(_REPO_ROOT / "backend").is_dir()


def test_advisor_uses_lightweight_fast_model(tmp_path):
    import asyncio
    from datetime import date

    from sqlalchemy import create_engine

    from app.agents.advisor_graph import answer_financial_question
    from app.core.config import Settings
    from app.db.session import make_session_factory
    from app.models.tables import Base, User

    eng = create_engine(f"sqlite:///{tmp_path / 'adv.db'}")
    Base.metadata.create_all(eng)
    SF = make_session_factory(eng)
    used_models: list[str] = []

    class FakeGemini:
        async def generate_advisor_answer(
            self, *, question, context_summary, model_id, tools=None, history=None
        ):
            used_models.append(model_id)
            assert tools is not None and len(tools) == 6
            # Verify tool callables actually query the SQLite vault safely
            by_name = {fn.__name__: fn for fn in tools}
            cov = by_name["get_data_coverage"]()
            assert cov["total_transactions"] == 0
            accts = by_name["list_accounts"]()
            assert accts["accounts"] == []
            return "All good.", {"input_tokens": 100, "output_tokens": 20}

    settings = Settings(
        _env_file=None,
        database_path=str(tmp_path / "adv.db"),
        gcp_project_id="demo-proj",
        gemini_model_fast="gemini-4-hydrogen",
        gemini_model_advisor="gemini-4-neon",
    )
    with SF() as db:
        u = User(email="u@example.com", display_name="U")
        db.add(u)
        db.commit()
        db.refresh(u)
        res = asyncio.run(
            answer_financial_question(
                db=db,
                settings=settings,
                user=u,
                question="How is my cash flow?",
                start_date=date(2026, 3, 1),
                end_date=date(2026, 3, 31),
                gemini=FakeGemini(),  # type: ignore[arg-type]
            )
        )
    assert used_models == ["gemini-4-hydrogen"]
    assert res["model"] == "gemini-4-hydrogen"


def test_advisor_agui_stream_emits_protocol_events_and_custom_blocks(tmp_path):
    import asyncio
    import json
    from datetime import date

    from sqlalchemy import create_engine

    from app.agents.advisor_graph import stream_advisor_agui
    from app.core.config import Settings
    from app.db.session import make_session_factory
    from app.models.tables import Account, Base, Transaction, User

    eng = create_engine(f"sqlite:///{tmp_path / 'agui.db'}")
    Base.metadata.create_all(eng)
    SF = make_session_factory(eng)

    class ToolCallingFakeGemini:
        async def generate_advisor_answer(
            self, *, question, context_summary, model_id, tools=None, history=None
        ):
            by_name = {fn.__name__: fn for fn in (tools or [])}
            by_name["get_spending_summary"]()
            return "## Summary\n\n- **Spend:** ₹5,000.00", {"input_tokens": 50, "output_tokens": 20}

    settings = Settings(
        _env_file=None,
        database_path=str(tmp_path / "agui.db"),
        gcp_project_id="demo-proj",
        gemini_model_fast="gemini-4-hydrogen",
    )

    async def _collect():
        events = []
        with SF() as db:
            u = User(email="agui@example.com", display_name="A")
            db.add(u)
            db.flush()
            acct = Account(user_id=u.id, name="HDFC", kind="savings", current_balance_minor=100000)
            db.add(acct)
            db.flush()
            db.add(
                Transaction(
                    user_id=u.id,
                    account_id=acct.id,
                    dedup_key="agui-1",
                    txn_date=date(2026, 3, 10),
                    direction="debit",
                    amount_minor=500000,
                    txn_type="expense",
                    merchant_clean="Swiggy",
                )
            )
            db.commit()
            async for frame in stream_advisor_agui(
                db=db,
                settings=settings,
                user=u,
                question="Where is my spend?",
                start_date=date(2026, 3, 1),
                end_date=date(2026, 3, 31),
                gemini=ToolCallingFakeGemini(),  # type: ignore[arg-type]
            ):
                if frame.startswith("data: "):
                    events.append(json.loads(frame[6:]))
        return events

    events = asyncio.run(_collect())
    types_seen = [e["type"] for e in events]
    assert types_seen[0] == "RUN_STARTED"
    assert "TOOL_CALL_START" in types_seen
    assert "TOOL_CALL_END" in types_seen
    assert "CUSTOM" in types_seen
    assert "TEXT_MESSAGE_CONTENT" in types_seen
    assert types_seen[-1] == "RUN_FINISHED"
    custom_kinds = [e["value"]["kind"] for e in events if e["type"] == "CUSTOM"]
    assert "kpi_grid" in custom_kinds
    assert "category_bars" in custom_kinds
