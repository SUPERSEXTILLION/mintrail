.PHONY: test test-backend test-web build-web lint dev-backend dev-web tf-validate

test: test-backend test-web

test-backend:
	cd backend && ../.venv/bin/pytest -q

test-web:
	cd web && npx vitest run

build-web:
	cd web && npm run build

lint:
	.venv/bin/ruff check backend

dev-backend:
	cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000

dev-web:
	cd web && npm run dev

tf-validate:
	terraform -chdir=infra/terraform fmt -check
	terraform -chdir=infra/terraform init -backend=false
	terraform -chdir=infra/terraform validate
