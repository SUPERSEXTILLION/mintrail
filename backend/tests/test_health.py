from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_health_endpoint_reports_ok_and_auth_mode(tmp_path):
    settings = Settings(
        _env_file=None,
        database_path=str(tmp_path / "health.db"),
        auth_mode="local",
        session_secret="test-secret-key-at-least-32-chars!!",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["auth_mode"] == "local"
    assert body["app_name"] == "Mintline"
