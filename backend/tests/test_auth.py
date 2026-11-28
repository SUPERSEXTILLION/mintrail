from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.session import make_session_factory
from app.main import create_app
from app.models.tables import AuditLog, User


def _settings(tmp_path, **overrides) -> Settings:
    base = dict(
        database_path=str(tmp_path / "auth.db"),
        auth_mode="local",
        allowed_emails="owner@example.com",
        session_secret="test-secret-key-at-least-32-chars!!",
        session_cookie_secure=False,
        google_client_id="client-id",
        google_client_secret="client-secret",
    )
    base.update(overrides)
    return Settings(**base)


def test_local_auth_register_login_me_and_logout(tmp_path):
    app = create_app(_settings(tmp_path, auth_mode="local"))
    with TestClient(app) as client:
        # Unauthenticated /me returns 401
        assert client.get("/api/v1/auth/me").status_code == 401

        # Public config exposes auth_mode and landing flag without leaking secrets
        cfg = client.get("/api/v1/auth/config").json()
        assert cfg["auth_mode"] == "local"
        assert cfg["needs_setup"] is True
        assert "session_secret" not in cfg

        # First-run setup creates initial local owner
        setup_resp = client.post(
            "/api/v1/auth/local/setup",
            json={"email": "owner@example.com", "password": "strong-password-123", "display_name": "Owner"},
        )
        assert setup_resp.status_code == 200
        assert setup_resp.json()["email"] == "owner@example.com"

        # Cookie authenticates /me
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["email"] == "owner@example.com"

        # Second setup attempt is blocked
        again = client.post(
            "/api/v1/auth/local/setup",
            json={"email": "other@example.com", "password": "strong-password-123"},
        )
        assert again.status_code == 403

        # Logout clears cookie
        assert client.post("/api/v1/auth/logout").status_code == 200
        assert client.get("/api/v1/auth/me").status_code == 401

        # Wrong password denied and audited
        bad = client.post(
            "/api/v1/auth/local/login",
            json={"email": "owner@example.com", "password": "wrong-password"},
        )
        assert bad.status_code == 401

        # Correct password logs back in
        good = client.post(
            "/api/v1/auth/local/login",
            json={"email": "owner@example.com", "password": "strong-password-123"},
        )
        assert good.status_code == 200
        assert client.get("/api/v1/auth/me").status_code == 200


def test_google_oauth_allowlist_blocks_unauthorized_email(tmp_path, monkeypatch):
    app = create_app(
        _settings(
            tmp_path,
            auth_mode="google_oauth",
            allowed_emails="allowed@example.com",
        )
    )

    async def fake_exchange(settings, code: str, code_verifier: str, redirect_uri: str) -> dict:
        if code == "good-code":
            return {"email": "allowed@example.com", "email_verified": True, "name": "Allowed User"}
        return {"email": "intruder@example.com", "email_verified": True, "name": "Intruder"}

    monkeypatch.setattr("app.api.auth.exchange_google_code", fake_exchange)

    with TestClient(app) as client:
        # Start OAuth sets state + verifier cookies and returns redirect
        start = client.get("/api/v1/auth/google/start", follow_redirects=False)
        assert start.status_code == 302
        assert "accounts.google.com" in start.headers["location"]
        state = start.cookies["mintrail_oauth_state"]

        # Unauthorized email -> 403 and no user created
        denied = client.get(
            f"/api/v1/auth/google/callback?code=bad-code&state={state}",
            follow_redirects=False,
        )
        assert denied.status_code == 403

        SessionLocal = make_session_factory(app.state.engine)
        with SessionLocal() as db:
            assert db.query(User).count() == 0
            denials = db.query(AuditLog).filter_by(outcome="deny").all()
            assert len(denials) == 1

        # Start again for allowed email
        start2 = client.get("/api/v1/auth/google/start", follow_redirects=False)
        state2 = start2.cookies["mintrail_oauth_state"]
        ok = client.get(
            f"/api/v1/auth/google/callback?code=good-code&state={state2}",
            follow_redirects=False,
        )
        assert ok.status_code == 302
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["email"] == "allowed@example.com"
