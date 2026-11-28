import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.accounts import router as accounts_router
from app.api.auth import router as auth_router
from app.api.categories import router as categories_router
from app.api.imports import router as imports_router
from app.api.overview import router as overview_router
from app.api.settings import router as settings_router
from app.api.transactions import router as transactions_router
from app.core.config import Settings
from app.db.session import create_db_engine, init_db, make_session_factory

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("kosh")


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or Settings()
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
    app.include_router(transactions_router)
    app.include_router(settings_router)

    # Mount compiled Vite SPA if present (production single-container Cloud Run build)
    dist_path = (
        Path(cfg.web_dist_dir) if cfg.web_dist_dir else Path(__file__).resolve().parents[2] / "web" / "dist"
    )
    if dist_path.is_dir() and (dist_path / "index.html").is_file():
        assets_dir = dist_path / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            candidate = dist_path / full_path
            if full_path and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(dist_path / "index.html")

    return app


app = create_app()
