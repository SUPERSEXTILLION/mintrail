# Stage 1: Build React 19 Vite PWA
FROM node:22-slim AS web-build
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
RUN npm run build

# Stage 2: Fetch Litestream static binary for continuous SQLite WAL replication to GCS
FROM litestream/litestream:0.3.13 AS litestream-bin

# Stage 3: Minimal Python 3.12 runtime serving FastAPI + LangGraph + compiled SPA
FROM --platform=linux/amd64 python:3.12-slim
WORKDIR /app

COPY --from=litestream-bin /usr/local/bin/litestream /usr/local/bin/litestream

COPY backend/pyproject.toml /app/backend/pyproject.toml
COPY backend/app /app/backend/app
COPY backend/alembic.ini /app/backend/alembic.ini
COPY backend/alembic /app/backend/alembic
RUN python -m venv /opt/mintrail \
 && /opt/mintrail/bin/pip install --no-cache-dir -q /app/backend \
 && ln -s /opt/mintrail/bin/uvicorn /usr/local/bin/uvicorn \
 && ln -s /opt/mintrail/bin/alembic /usr/local/bin/alembic

COPY --from=web-build /src/web/dist /app/web/dist
COPY infra/litestream.yml /etc/litestream.yml
COPY infra/docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    DATABASE_PATH=/data/app.db \
    LOCAL_STORAGE_DIR=/data/uploads \
    WEB_DIST_DIR=/app/web/dist

RUN useradd --uid 12021 --no-create-home --shell /usr/sbin/nologin mintrail \
 && mkdir -p /data/uploads \
 && chown -R 12021:12021 /app /data

USER 12021
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD /opt/mintrail/bin/python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8080\")}/api/v1/health', timeout=3)" || exit 1

# Build-time smoke check as non-root user
RUN litestream version && /opt/mintrail/bin/python -c "import app.main"

WORKDIR /app/backend
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
