import re
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import HTTPException, Request

DEFAULT_INSECURE_SESSION_SECRET = "dev-insecure-session-secret-change-in-production"

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
# Heuristic detector for common catastrophic-backtracking nested quantifiers like (a+)+ or (.*)*
_NESTED_QUANTIFIER_RE = re.compile(r"\([^)]*[+*][^)]*\)\s*[+*{]")


def sanitize_upload_filename(raw_name: str | None, fallback: str = "statement.pdf") -> str:
    """Strip directory traversal components and unsafe characters from uploaded filenames."""
    base = Path((raw_name or "").replace("\\", "/")).name.strip()
    if not base or base in {".", ".."}:
        return fallback
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    if not cleaned:
        return fallback
    if len(cleaned) > 120:
        stem = Path(cleaned).stem[:100]
        suffix = Path(cleaned).suffix[:20]
        cleaned = f"{stem}{suffix}"
    return cleaned


def neutralize_csv_cell(value: str | None) -> str:
    """Prevent spreadsheet formula injection (CWE-1236) on untrusted string cells."""
    text = "" if value is None else str(value)
    if text and (text[0] in _CSV_FORMULA_PREFIXES or text.lstrip().startswith(_CSV_FORMULA_PREFIXES)):
        return f"'{text}"
    return text


def validate_regex_pattern(pattern: str, max_length: int = 128) -> None:
    """Validate user-supplied regex rules for syntax, length, and basic ReDoS safety."""
    trimmed = pattern.strip()
    if not trimmed:
        raise ValueError("Regex pattern cannot be empty")
    if len(trimmed) > max_length:
        raise ValueError(f"Regex pattern exceeds maximum length of {max_length} characters")
    if _NESTED_QUANTIFIER_RE.search(trimmed):
        raise ValueError("Regex pattern contains unsafe nested quantifiers")
    try:
        re.compile(trimmed)
    except re.error as exc:
        raise ValueError(f"Invalid regular expression: {exc}") from exc


def client_ip_from_request(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip() or "unknown"
    return request.client.host if request.client else "unknown"


class InMemoryRateLimiter:
    """Thread-safe sliding-window rate limiter for single-container deployments."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._last_gc = time.monotonic()

    def check(self, *, bucket: str, identifier: str, limit: int, window_seconds: float) -> None:
        now = time.monotonic()
        key = f"{bucket}:{identifier}"
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please slow down and try again shortly.",
                )
            q.append(now)

            # Periodic sweep so stale keys do not accumulate over long uptimes
            if now - self._last_gc > 300:
                stale = [k for k, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
                for k in stale:
                    del self._hits[k]
                self._last_gc = now
