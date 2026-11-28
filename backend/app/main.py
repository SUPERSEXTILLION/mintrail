import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.accounts import router as accounts_router
from app.api.auth import router as auth_router
from app.api.categories import router as categories_router
from app.api.imports import router as imports_router
from app.api.overview import router as overview_router
from app.api.plan import router as plan_router
from app.api.reports import router as reports_router
from app.api.settings import router as settings_router
from app.api.transactions import router as transactions_router
from app.core.config import Settings
from app.core.security import InMemoryRateLimiter
from app.db.session import create_db_engine, init_db, make_session_factory

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("mintrail")

_CSP_POLICY = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com data:; "
    "img-src 'self' data: https:; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "frame-ancestors 'none'; "
    "base-uri 'self'"
)


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or Settings()
    cfg.validate_production_security()
    logger.info(
        "Starting %s (auth_mode=%s, gcp_project_id=%s, vertex_location=%s, db=%s)",
        cfg.app_name,
        cfg.auth_mode,
        cfg.gcp_project_id or "<unset>",
        cfg.vertex_location,
        cfg.database_path,
    )
    engine = create_db_engine(cfg.database_path)
    session_factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(engine)
        yield
        engine.dispose()

    app = FastAPI(title=cfg.app_name, version="0.1.0", lifespan=lifespan)
    app.state.settings = cfg
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.rate_limiter = InMemoryRateLimiter()

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Content-Security-Policy", _CSP_POLICY)
        if cfg.app_env.strip().lower() == "production":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response

    @app.get("/api/v1/health", tags=["system"])
    def health() -> dict:
        return {
            "status": "ok",
            "app_name": cfg.app_name,
            "auth_mode": cfg.auth_mode,
        }

    app.include_router(auth_router)
    app.include_router(accounts_router)
    app.include_router(categories_router)
    app.include_router(imports_router)
    app.include_router(overview_router)
    app.include_router(reports_router)
    app.include_router(plan_router)
    app.include_router(transactions_router)
    app.include_router(settings_router)

    # Mount compiled Vite SPA if present (production single-container Cloud Run build)
    dist_path = (
        Path(cfg.web_dist_dir) if cfg.web_dist_dir else Path(__file__).resolve().parents[2] / "web" / "dist"
    ).resolve()
    if dist_path.is_dir() and (dist_path / "index.html").is_file():
        assets_dir = dist_path / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path:
                candidate = (dist_path / full_path).resolve()
                if candidate.is_relative_to(dist_path) and candidate.is_file():
                    return FileResponse(candidate)
            return FileResponse(dist_path / "index.html")

    return app


app = create_app()
