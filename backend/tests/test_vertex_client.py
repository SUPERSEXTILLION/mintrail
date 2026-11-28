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
