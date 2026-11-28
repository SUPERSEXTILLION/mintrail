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
