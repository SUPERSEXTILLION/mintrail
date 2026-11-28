import logging
from typing import Any

from sqlalchemy.orm import Session, sessionmaker

from app.models.tables import AuditLog

logger = logging.getLogger(__name__)

_SENSITIVE_FRAGMENTS = (
    "secret",
    "token",
    "password",
    "passwd",
    "authorization",
    "cookie",
    "api_key",
    "apikey",
    "private_key",
)


def _sanitize_meta(meta: dict[str, Any] | None) -> dict[str, Any]:
    if not meta:
        return {}
    cleaned: dict[str, Any] = {}
    for key, val in meta.items():
        lowered = str(key).lower()
        if any(frag in lowered for frag in _SENSITIVE_FRAGMENTS):
            cleaned[key] = "[REDACTED]"
        elif isinstance(val, dict):
            cleaned[key] = _sanitize_meta(val)
        else:
            cleaned[key] = val
    return cleaned


def record_audit(
    db: Session,
    *,
    action: str,
    user_id: int | None = None,
    resource_type: str = "",
    resource_id: str = "",
    outcome: str = "allow",
    meta: dict[str, Any] | None = None,
) -> AuditLog:
    """Write an audit row inside the caller's active transaction."""
    row = AuditLog(
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        outcome=outcome,
        meta_json=_sanitize_meta(meta),
    )
    db.add(row)
    return row


def try_record_denial(
    session_factory: sessionmaker[Session],
    *,
    action: str,
    user_id: int | None = None,
    resource_type: str = "",
    resource_id: str = "",
    meta: dict[str, Any] | None = None,
) -> None:
    """Write a denial audit row in its own transaction so rolled-back requests still leave a trace."""
    try:
        with session_factory() as db:
            record_audit(
                db,
                action=action,
                user_id=user_id,
                resource_type=resource_type,
                resource_id=resource_id,
                outcome="deny",
                meta=meta,
            )
            db.commit()
    except Exception:
        logger.exception("Failed to write denial audit row for action=%s", action)
