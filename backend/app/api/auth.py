import hmac
import secrets

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user, get_db, get_settings
from app.auth.google_oidc import (
    build_google_authorize_url,
    exchange_google_code,
    generate_pkce_pair,
)
from app.auth.local_auth import DUMMY_PASSWORD_HASH, hash_password, verify_password
from app.auth.session import sign_session_token
from app.core.config import Settings
from app.core.security import client_ip_from_request
from app.models.tables import User
from app.services.audit import record_audit, try_record_denial

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

_OAUTH_STATE_COOKIE = "mintrail_oauth_state"
_OAUTH_VERIFIER_COOKIE = "mintrail_oauth_verifier"


class LocalSetupRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=256)
    display_name: str = Field(default="", max_length=255)


class LocalLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=256)


def _user_payload(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "avatar_url": user.avatar_url,
        "default_currency": user.default_currency,
        "fy_start_month": user.fy_start_month,
        "auto_purge_files": user.auto_purge_files,
        "cash_withdrawal_as_expense": user.cash_withdrawal_as_expense,
    }


def _set_session_cookie(response: Response, settings: Settings, user_id: int) -> None:
    token = sign_session_token(settings, user_id)
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        max_age=settings.session_max_age_seconds,
        path="/",
    )


@router.get("/config")
def auth_config(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    user_count = db.query(func.count(User.id)).scalar() or 0
    return {
        "app_name": settings.app_name,
        "auth_mode": settings.auth_mode,
        "show_public_landing": settings.show_public_landing,
        "needs_setup": settings.auth_mode == "local" and user_count == 0,
        "google_configured": bool(settings.google_client_id and settings.google_client_secret),
    }


@router.get("/me")
def auth_me(user: User = Depends(get_current_user)) -> dict:
    return _user_payload(user)


@router.post("/logout")
def auth_logout(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict:
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    return {"ok": True}


@router.post("/local/setup")
def local_setup(
    body: LocalSetupRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if settings.auth_mode != "local":
        raise HTTPException(status_code=403, detail="Local auth is disabled")

    existing = db.query(func.count(User.id)).scalar() or 0
    if existing > 0:
        try_record_denial(
            request.app.state.session_factory,
            action="auth.local_setup",
            resource_type="user",
            meta={"reason": "already_initialized"},
        )
        raise HTTPException(status_code=403, detail="Workspace is already initialized")

    email = body.email.strip().lower()
    user = User(
        email=email,
        display_name=body.display_name.strip() or email.split("@")[0],
        password_hash=hash_password(body.password),
    )
    db.add(user)
    db.flush()
    record_audit(
        db,
        user_id=user.id,
        action="auth.local_setup",
        resource_type="user",
        resource_id=str(user.id),
        outcome="allow",
        meta={"email": email},
    )
    db.commit()
    _set_session_cookie(response, settings, user.id)
    return _user_payload(user)


@router.post("/local/login")
def local_login(
    body: LocalLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if settings.auth_mode != "local":
        raise HTTPException(status_code=403, detail="Local auth is disabled")

    if settings.rate_limit_enabled and hasattr(request.app.state, "rate_limiter"):
        request.app.state.rate_limiter.check(
            bucket="local_login",
            identifier=client_ip_from_request(request),
            limit=20,
            window_seconds=60.0,
        )

    email = body.email.strip().lower()
    user = db.query(User).filter(User.email == email).one_or_none()
    if user is None or not user.password_hash:
        # Equalize response timing to mitigate email-enumeration oracle
        verify_password(DUMMY_PASSWORD_HASH, body.password)
        valid = False
    else:
        valid = verify_password(user.password_hash, body.password)

    if not valid or user is None:
        try_record_denial(
            request.app.state.session_factory,
            action="auth.local_login",
            resource_type="session",
            meta={"email": email},
        )
        raise HTTPException(status_code=401, detail="Invalid email or password")

    record_audit(
        db,
        user_id=user.id,
        action="auth.local_login",
        resource_type="session",
        resource_id=str(user.id),
        outcome="allow",
    )
    db.commit()
    _set_session_cookie(response, settings, user.id)
    return _user_payload(user)


@router.get("/google/start")
def google_start(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    if settings.auth_mode != "google_oauth":
        raise HTTPException(status_code=403, detail="Google OAuth is disabled")
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google OAuth credentials are not configured")

    state = secrets.token_urlsafe(32)
    verifier, challenge = generate_pkce_pair()
    redirect_uri = f"{settings.public_base_url.rstrip('/')}/api/v1/auth/google/callback"
    url = build_google_authorize_url(
        settings,
        state=state,
        code_challenge=challenge,
        redirect_uri=redirect_uri,
    )
    resp = RedirectResponse(url=url, status_code=302)
    resp.set_cookie(
        _OAUTH_STATE_COOKIE,
        state,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        max_age=600,
        path="/",
    )
    resp.set_cookie(
        _OAUTH_VERIFIER_COOKIE,
        verifier,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        max_age=600,
        path="/",
    )
    return resp


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    if settings.auth_mode != "google_oauth":
        raise HTTPException(status_code=403, detail="Google OAuth is disabled")

    cookie_state = request.cookies.get(_OAUTH_STATE_COOKIE)
    cookie_verifier = request.cookies.get(_OAUTH_VERIFIER_COOKIE)
    if (
        not code
        or not state
        or not cookie_state
        or not cookie_verifier
        or not hmac.compare_digest(state, cookie_state)
    ):
        try_record_denial(
            request.app.state.session_factory,
            action="auth.google_callback",
            resource_type="session",
            meta={"reason": "invalid_state"},
        )
        raise HTTPException(status_code=400, detail="Invalid OAuth state")

    redirect_uri = f"{settings.public_base_url.rstrip('/')}/api/v1/auth/google/callback"
    try:
        profile = await exchange_google_code(settings, code, cookie_verifier, redirect_uri)
    except httpx.HTTPError as exc:
        try_record_denial(
            request.app.state.session_factory,
            action="auth.google_callback",
            resource_type="session",
            meta={"reason": "token_exchange_failed"},
        )
        raise HTTPException(status_code=502, detail="Google OAuth token exchange failed") from exc
    email = str(profile.get("email", "")).strip().lower()
    email_verified = bool(profile.get("email_verified", False))

    if not email_verified or not settings.is_email_allowed(email):
        try_record_denial(
            request.app.state.session_factory,
            action="auth.google_callback",
            resource_type="session",
            meta={"email": email, "reason": "not_in_allowlist"},
        )
        raise HTTPException(status_code=403, detail="This email address is not authorized")

    user = db.query(User).filter(User.email == email).one_or_none()
    if user is None:
        user = User(
            email=email,
            display_name=str(profile.get("name") or email.split("@")[0]),
            avatar_url=profile.get("picture"),
        )
        db.add(user)
        db.flush()
    else:
        if profile.get("name"):
            user.display_name = str(profile["name"])
        if profile.get("picture"):
            user.avatar_url = str(profile["picture"])

    record_audit(
        db,
        user_id=user.id,
        action="auth.google_callback",
        resource_type="session",
        resource_id=str(user.id),
        outcome="allow",
        meta={"email": email},
    )
    db.commit()

    resp = RedirectResponse(url="/", status_code=302)
    resp.delete_cookie(_OAUTH_STATE_COOKIE, path="/")
    resp.delete_cookie(_OAUTH_VERIFIER_COOKIE, path="/")
    _set_session_cookie(resp, settings, user.id)
    return resp
