<div align="center">
  <img src="web/public/logo-wordmark.svg" alt="Mintline" width="240" />

  <h3>Self-Hosted Multi-Agent Personal Finance &amp; Wealth Terminal</h3>

  <p>
    Drop bank, credit card, and payment-app statements (PDF, Excel, CSV) to get balance-verified extraction,
    zero double-counting reconciliation, unified net-worth tracking (banks, FDs, RDs, Gold, Chits, EPF, SIPs, Loans),
    and an interactive financial assistant on a single private container.
  </p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3fe280?style=flat-square" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/python-3.12+-3fe280?style=flat-square&logo=python&logoColor=white" alt="Python 3.12+" />
    <img src="https://img.shields.io/badge/react-19-3fe280?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/fastapi-0.115+-3fe280?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/terraform-GCP%20Cloud%20Run-3fe280?style=flat-square&logo=terraform&logoColor=white" alt="Terraform GCP" />
    <img src="https://img.shields.io/badge/PRs-welcome-7fee64?style=flat-square" alt="PRs Welcome" />
  </p>

  <p>
    <a href="#product-showcase">Screenshots</a> &middot;
    <a href="#key-features">Features</a> &middot;
    <a href="#architecture">Architecture</a> &middot;
    <a href="#quickstart">Quickstart</a> &middot;
    <a href="#cloud-deployment-terraform">Cloud Deploy</a> &middot;
    <a href="#contributing">Contributing</a> &middot;
    <a href="#security--privacy-policy">Security</a> &middot;
    <a href="#license">License</a>
  </p>
</div>

---

## Product Showcase

### Overview &amp; Cash-Flow Telemetry
Track net worth, total inflow, true spend (net of refunds and excluding paired self-transfers), net savings, investments added, cash-flow trends, and category breakdown across `7d`, `14d`, `1M`, `3M`, `6M`, `1Y`, `FY`, `All`, or custom date windows.

![Mintline Overview Dashboard](assets/Overview%20Page%20View1.png)

### Full-Range Calendar Spend Matrix, Top Merchants &amp; Recurring Commitments
Every calendar day across your selected range (up to a full 365-day / 53-week matrix) rendered with live hover spend readouts, top counterparties, and auto-detected monthly fixed commitments.

![Mintline Spend Matrix and Recurring Summary](assets/Overview%20Page%20View2.png)

### Unified Accounts &amp; Offline Wealth Registry
Manage liquid savings banks, credit cards, cash wallets, Fixed Deposits (rate and maturity), Recurring Deposits, Stocks, Mutual Funds, EPF, Physical/Scheme Gold (auto-calculated `grams x rate`), Chits, and Loans in one net-worth ledger.

![Mintline Accounts and Wealth Hub](assets/Accounts%20Page%20View.png)

### Canonical Transactions Ledger
Search by merchant, UPI remark, raw narration, or UTR; filter by direction (Debit/Credit), account, category, transaction type, date range, or review status; sort by date, amount, or merchant; tag categories inline with instant filtered totals.

![Mintline Transactions Ledger](assets/Transactions%20Page%20View.png)

### Statement Ingestion &amp; Human-in-the-Loop Triage Inbox
Upload password-protected or unprotected PDF, XLSX, XLS, CSV, or TXT statements with real-time SSE stage streaming, balance-checksum verification, and merchant-grouped one-click rule creation.

![Mintline Imports and Review Queue](assets/Imports%20Page%20View.png)

### Recurring &amp; Cash-Flow Commitments
Automatically detects monthly, quarterly, and yearly subscriptions, EMIs, SIPs, utilities, and payroll streams, highlighting price changes.

![Mintline Recurring Commitments](assets/Recurring%20Page%20View.png)

### System Configuration, AI Cost Telemetry &amp; Local Rules
Configure model routing, auto-purge retention, ATM cash accounting, inspect per-model token cost telemetry, manage zero-token deterministic merchant rules, and export full JSON backups.

![Mintline Settings and Telemetry](assets/Settings%20Page%20View.png)

---

## Key Features

- **Balance-Verified Statement Extraction:** Parses monthly or full-year PDF, XLSX, XLS, CSV, and TXT bank/credit-card statements. A deterministic Python verifier checks `Opening + Credits - Debits == Closing` and running-balance continuity, automatically retrying mismatched PDF chunks.
- **Exact Minor-Unit Accounting:** All monetary amounts are stored as exact integers (`paise` / `cents`) with zero floating-point rounding drift.
- **Zero Double-Counting Multi-Source Reconciliation:**
  - Bank and Credit Card statements act as **canonical ledgers**; payment apps (CRED, PhonePe) act as **enrichment layers** (attaching store item descriptions, tolerating reward/coin deltas, and filtering `failed` rows).
  - Cross-account self-transfers are paired via exact 12-digit UPI UTR or fuzzy same-amount +/- 1-day matching so internal transfers never inflate inflow or spend.
  - Same-day ACH bounce reversals are paired automatically; ATM withdrawals link to your Cash Wallet; FD/RD/SIP/Gold/Chit flows surface 1-click portfolio link suggestions.
- **Human-in-the-Loop (HIL) Learning Loop:** Ambiguous payees are grouped by merchant in the Review Inbox. Tagging a payee once creates a deterministic local rule (0 LLM tokens) that updates all historical and future matches.
- **Interactive AI Financial Assistant:** Ask natural-language questions over PII-free aggregated metrics for your active date window using a fast, low-cost model tier.
- **Private &amp; Self-Hostable:** Supports built-in Google OAuth 2.0 (PKCE + `ALLOWED_EMAILS` allowlist) for Cloud Run and `AUTH_MODE=local` (Argon2id) for GCP-free local Docker hosting.

---

## Architecture

```mermaid
flowchart LR
    U["Statement Upload (PDF / XLSX / CSV / TXT)"] --> S["RAM-Only Decrypt & Page-1 PII Scrubber"]
    S --> E["Parallel AI Extraction (LangGraph)"]
    E --> V["Deterministic Balance-Checksum Verifier"]
    V -- "Mismatch" --> R["Targeted Chunk Self-Heal"]
    R --> V
    V -- "Verified" --> D["UTR & Fingerprint Deduplicator"]
    D --> C["Local Merchant Rules (0 Tokens) -> Fast Batch Tagger"]
    C --> M["Multi-Source Reconciler (Transfers, CRED, ATM, Recurring)"]
    M --> DB[("SQLite WAL + Litestream GCS")]
    DB --> UI["React 19 + Radix UI Terminal"]
```

### Tech Stack

| Layer | Technology |
|-------|------------|
| Backend API | FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, Python 3.12 |
| Agent Pipeline | LangGraph, `google-genai` (Vertex AI via Google ADC, zero static API keys) |
| Database &amp; Backup | SQLite (WAL mode) + Litestream continuous WAL replication to GCS |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Radix UI, Recharts |
| Infrastructure | Multi-stage Docker image, Docker Compose, Terraform (`hashicorp/google ~> 6.0`) |

---

## Quickstart

### Prerequisites

- **Python 3.12+** (recommended: [uv](https://docs.astral.sh/uv/))
- **Node.js 20+** and `npm`
- **Google Cloud ADC** (for AI statement extraction &amp; chat): `gcloud auth application-default login` with Vertex AI API enabled on your GCP project

### 1. Clone &amp; Configure Environment

```bash
git clone <your-repo-url>
cd personal-expense-tracker-ai-agents
cp .env.example .env
```

Edit `.env`:
- Set `GCP_PROJECT_ID` to your Google Cloud project ID (authenticated via Google ADC; no API key required).
- Keep `AUTH_MODE=local` for local single-user setup, or switch to `AUTH_MODE=google_oauth` with `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `ALLOWED_EMAILS` for Cloud Run.

### 2. Run Locally (Development)

```bash
# Install backend + frontend dependencies
make install

# Run database migrations
make migrate

# Terminal 1: FastAPI backend (port 8000)
make dev-backend

# Terminal 2: Vite frontend dev server (port 5173, proxied to :8000)
make dev-web
```

Or build the frontend once (`cd web && npm run build`) and serve the full app directly from `http://localhost:8000`.
Offline UI preview with synthetic fixture data is available at `http://localhost:8000/?fixtures=1` and the component gallery at `/dev/kit`.

### 3. Run with Docker Compose

```bash
docker compose up --build
```

Open `http://localhost:8080` and create your owner account on first launch.

---

## Cloud Deployment (Terraform)

Mintline deploys to a single **GCP Cloud Run** container (`max-instances = 1`, scale-to-zero) with SQLite replicated continuously via Litestream to a private GCS bucket.

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your project_id, image, public_base_url, and allowed_emails

terraform init
terraform plan
terraform apply
```

Provisioned resources in `infra/terraform/`:
- Required GCP APIs (Cloud Run, Artifact Registry, Secret Manager, Vertex AI, Storage)
- Private Artifact Registry repository
- Private versioned GCS bucket for Litestream SQLite replication and raw statement storage
- Dedicated Cloud Run runtime Service Account with least-privilege IAM (`roles/aiplatform.user`, bucket admin, secret accessor)
- Secret Manager entries for session signing key and Google OAuth credentials

---

## Project Structure

```text
.
├── assets/                 # Application screenshots for documentation
├── backend/
│   ├── alembic/            # SQLite schema migrations
│   ├── app/
│   │   ├── agents/         # LangGraph ingestion & financial advisor workflows
│   │   ├── api/            # FastAPI routers (auth, accounts, transactions, imports, overview, settings)
│   │   ├── auth/           # Google OAuth 2.0 PKCE + local Argon2id sessions
│   │   ├── core/           # Exact money math, PII scrubber, PDF/Excel loaders, dedup, verifier
│   │   ├── models/         # SQLAlchemy ORM tables (user_id scoped)
│   │   └── services/       # Reconciler, analytics, rules, categories, audit log
│   └── tests/              # Pytest suite (unit + FastAPI integration tests)
├── infra/
│   ├── docker/             # Multi-stage Dockerfile and Litestream entrypoint
│   └── terraform/          # Pure-GCP Cloud Run + GCS + Secret Manager IaC
├── web/
│   ├── public/             # Mintline SVGs, favicons, and PWA manifest
│   └── src/                # React 19 app, Radix UI design kit, charts, Vitest suite
├── docker-compose.yml
├── Makefile
├── LICENSE
└── README.md
```

---

## Testing &amp; Quality Checks

```bash
# Backend unit & API tests + Ruff lint
cd backend && ../.venv/bin/pytest -q && ../.venv/bin/ruff check app tests

# Frontend unit tests, design-system invariants & production build
cd web && npx vitest run && npm run build

# Infrastructure validation
terraform -chdir=infra/terraform validate
```

---

## Security &amp; Privacy Policy

Mintline is built for sensitive personal financial data:

1. **Local PII Scrubbing:** Page-1 statement headers (account holder email, phone, CIF/CRN/CKYC, full account numbers) are redacted before external AI extraction while keeping only the last-4 mask for account matching.
2. **RAM-Only PDF Passwords:** Passwords supplied for encrypted bank PDFs are used strictly in memory to decrypt pages and are never logged, persisted to disk, or stored in SQLite.
3. **Optional Source Auto-Purge:** Enable **Auto-purge raw uploaded statements** in Settings to delete uploaded PDFs/spreadsheets immediately after balance-verified import.
4. **Hardened Sessions &amp; Auth:** OAuth 2.0 with PKCE + CSRF state cookies, `HttpOnly` / `SameSite=Lax` signed sessions, `ALLOWED_EMAILS` allowlist enforcement, Argon2id password hashing in local mode, and structured audit logging with automatic secret redaction.
5. **No Personal Data in Git:** Never commit real bank statements, `.env`, or SQLite databases. `.gitignore` excludes `data/`, `*.db`, `.env`, and local docs.
6. **Reporting Vulnerabilities:** Please do not open public issues for security vulnerabilities. Use GitHub Private Vulnerability Reporting (Security Advisories) or contact the maintainers privately with reproduction steps so a fix can be released before public disclosure.

---

## Contributing

Contributions of all kinds are welcome: bank/card format improvements, new wealth asset types, UI polish, bug fixes, tests, and documentation.

### Workflow

1. Fork the repository and create a topic branch from `main` (e.g., `git checkout -b feat/sbi-credit-card-parser`).
2. Follow the engineering standards below:
   - **Exact Money Math:** Represent all currency amounts in integer minor units (`amount_minor`); never use floats for accounting totals.
   - **Design System Discipline:** Keep all hex color literals strictly inside `web/src/styles/tokens.css` (enforced by `colours.test.ts`). Use designed Radix UI primitives from `web/src/components/kit/index.tsx` with zero native `<select>`, `<input type="checkbox">`, `<input type="radio">`, or `<input type="date">` elements (enforced by `noNativeInputs.test.ts`).
   - **Privacy First:** Never commit sample files containing real personal financial data; use synthetic fixtures only.
   - **Tests Required:** Add or update tests in `backend/tests/` and/or `web/src/` and verify `pytest`, `ruff`, `vitest`, and `npm run build` all pass.
3. Commit using clear [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`).
4. Open a Pull Request describing the motivation, changes, and verification steps (include screenshots for UI changes).

### Code of Conduct

Be respectful, constructive, and welcoming in all issues, pull requests, and discussions. Harassment, personal attacks, or discriminatory behavior will not be tolerated.

---

## Roadmap

- [ ] Multi-currency live FX conversion for USD/EUR/GBP assets
- [ ] Mutual fund CAS / NSDL statement parser with XIRR calculation
- [ ] Budget envelopes and monthly category spending alerts
- [ ] Automated recurring bill reminders and anomaly notifications
- [ ] Mobile PWA offline transaction quick-add for cash expenses

---

## Contributors

Thanks to everyone helping build Mintline!

- **Santosh Kumar G** - Creator &amp; Maintainer

Want to see your name here? Check the open issues or submit a PR following the [Contributing](#contributing) guide.

---

## License

Mintline is released under the [MIT License](LICENSE).

> **Disclaimer:** Mintline is a personal bookkeeping and analytics tool for informational purposes only and does not constitute financial, tax, or investment advice.
