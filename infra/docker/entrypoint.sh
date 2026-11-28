#!/bin/sh
set -eu

DB_PATH="${DATABASE_PATH:-/data/app.db}"
PORT="${PORT:-8080}"

mkdir -p "$(dirname "$DB_PATH")" "${LOCAL_STORAGE_DIR:-/data/uploads}"

if [ -n "${GCS_BUCKET:-}" ]; then
  echo "[mintline] Restoring SQLite replica from gs://${GCS_BUCKET}/db/app.db (if exists)..."
  litestream restore -if-replica-exists -config /etc/litestream.yml "$DB_PATH"
fi

echo "[mintline] Running Alembic migrations..."
alembic upgrade head

if [ -n "${GCS_BUCKET:-}" ]; then
  echo "[mintline] Starting uvicorn under Litestream GCS replication on port ${PORT}..."
  exec litestream replicate -config /etc/litestream.yml \
    -exec "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips=*"
else
  echo "[mintline] Starting uvicorn in local SQLite mode on port ${PORT}..."
  exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT}"
fi
