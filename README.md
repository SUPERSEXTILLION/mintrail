# Mintline - Self-Hosted Multi-Agent Personal Finance & Wealth Terminal

An open-source, self-hostable personal expense tracker and unified net-worth dashboard powered by **FastAPI**, **LangGraph**, **Gemini 4** tiered models, **SQLite + Litestream (GCS)**, and a dark-first **React 19 + Vite + Radix UI** PWA.

Built to eliminate manual monthly Excel bookkeeping across multiple banks, credit cards, payment apps, and offline investments (Fixed Deposits, RDs, Gold, Chits, EPF, Stocks, Mutual Funds, and Loans) while hosting on a single GCP Cloud Run container for pennies per month.

## Key Features

- **Unified Dashboard & Date Analytics:** Filter by `7d`, `14d`, `1M`, `3M`, `6M`, `1Y`, `FY`, or custom calendar range. View Net Worth, Inflow, True Spend (net of refunds and excluding internal self-transfers), Savings Rate, Investments Added, Cash-Flow trends, Category Donut, Daily Spend Heatmap, and Recurring Commitments.
- **Complete Wealth & Offline Asset Hub:** Manage Savings Banks, Credit Cards, Cash Wallet (ATM), Fixed Deposits (rate and maturity tracking), RDs, Stocks, Mutual Funds, EPF, Physical/Scheme Gold (auto-calculated grams x rate), Chits (tenure and installment progress), and Loans/EMIs.
- **Gemini 4 Multi-Agent Ingestion Pipeline (LangGraph):**
  - Accepts `PDF` (including password-protected statements decrypted in RAM only), `XLSX`, `XLS`, `CSV`, and `TXT` spanning single months up to full financial years.
  - Scrubs page-1 PII headers (email, phone, CIF/CRN/CKYC, full account number while preserving last-4 mask) before sending pages to Gemini 4 Vision.
  - **Self-Healing Balance Verification:** Deterministic Python math verifier checks `Opening + Credits - Debits == Closing` and running-balance continuity; any mismatched PDF chunk automatically escalates to **Gemini 4 Neon** for precision re-extraction.
  - **Configurable Logical Model Tiers:** Route tasks across **Gemini 4 Hydrogen** (fast batch tagging), **Argon** (multimodal vision OCR), **Carbon** (reconciliation & recurring detection), and **Neon** (self-healing OCR & conversational "Ask My Finances" advisor).
- **Zero Double-Counting Accounting:**
  - Bank and Credit Card statements act as canonical ledgers; CRED and PhonePe statements act as enrichment layers (attaching store item details, tolerating reward-coin deltas, and discarding failed rows).
  - Exact 12-digit UPI UTR and fuzzy cross-bank self-transfer pairing, same-day ACH bounce reversal pairing, ATM -> Cash Wallet linking, and 1-click portfolio link suggestions.
  - Overlapping partial-year and full-FY uploads deduplicate idempotently.
- **Merchant-Grouped Needs Review Inbox:** Tag recurring unknowns once to create a local rule (0 LLM tokens) that updates all past and future matches, with inline `+ New Category` creation.
- **Private-by-Default Auth:** Built-in Google OAuth 2.0 (OIDC) + `ALLOWED_EMAILS` allowlist (\$0/mo on Cloud Run) or `AUTH_MODE=local` (Argon2id password) for GCP-free Docker Compose self-hosting.

## Quickstart (Local Docker Compose)

```bash
cp .env.example .env
# Set GCP_PROJECT_ID, change SESSION_SECRET in .env, and authenticate via Google ADC:
# gcloud auth application-default login
docker compose up --build
```

Open `http://localhost:8000` and create your local owner vault.

## Local Development

```bash
# Backend tests and API server (Python 3.12 via uv)
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -e "backend[dev]"
make test-backend
make dev-backend

# Frontend tests, offline fixture mode, and dev server
cd web && npm install
npx vitest run
npm run dev
# Visit http://localhost:5173/?fixtures=1 to explore the UI without a backend
# Visit http://localhost:5173/dev/kit for the Radix design-kit gallery
```

## Deploying to GCP Cloud Run with Terraform (Pure-GCP, ~$0.10/mo)

All GCP infrastructure lives in `infra/terraform/` using a single scale-to-zero Cloud Run container (`max_instance_count = 1`) with Litestream continuously streaming SQLite WAL backups to a private, versioned GCS bucket.

1. Create a Google OAuth 2.0 Web Client in GCP Console (`APIs & Services -> Credentials`).
2. Copy and configure Terraform variables:
   ```bash
   cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars
   ```
   Set `project_id`, `allowed_emails` (for example your personal Gmail), and `public_base_url`.
3. Provision infrastructure:
   ```bash
   terraform -chdir=infra/terraform init
   terraform -chdir=infra/terraform apply
   ```
4. Populate the three Secret Manager secrets created by Terraform (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`). Vertex AI calls authenticate automatically via the Cloud Run service account using Google ADC (`roles/aiplatform.user`), with zero static Gemini API keys.
5. Build and push the container image to the Artifact Registry repo output by Terraform, update `public_base_url` / OAuth redirect URI (`<service_url>/api/v1/auth/google/callback`), and deploy.

## Repository Layout

- `backend/`: FastAPI REST/SSE API, SQLite SQLAlchemy models, Alembic migrations, Google OAuth & local auth, reconciler, and LangGraph Gemini 4 agents.
- `web/`: React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI design kit, and Recharts dashboards.
- `infra/docker/` & `infra/litestream.yml`: Single-container multi-stage Docker build with Litestream GCS WAL replication.
- `infra/terraform/`: Pure-GCP Cloud Run v2, Artifact Registry, private versioned GCS bucket, Secret Manager, and optional custom domain mapping.

## Planned v2 Roadmap

- **Rust (`PyO3`) Native Core:** Port PDF pre-processing, PII redaction, and fuzzy reconciliation into a Rust crate while keeping LangGraph orchestration in Python.
- **Flutter Mobile App:** Native iOS/Android client consuming `/api/v1/*` with share-sheet statement upload and quick cash-expense entry.
- **Optional BigQuery / Parquet Export:** One-click anonymized ledger export for external BI exploration.
