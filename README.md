<div align="center">
  <br />
  <a href="#mintrail">
    <img src="web/public/logo-wordmark.svg" alt="Mintrail" width="260" />
  </a>

  <h3>Self-Hosted Multi-Agent Personal Finance &amp; Wealth Terminal</h3>

  <p>
    <strong>Every rupee, bank, card, crypto wallet, property, vehicle, FD, RD, SIP, EPF, Gold gram, and Chit in one private terminal.</strong><br />
    Drop raw PDF, Excel, or CSV bank statements for balance-verified AI extraction (Vertex AI, OpenAI, Anthropic, Local Ollama, or Offline Rules-Only),
    zero double-counting reconciliation, interactive Cashflow Sankey &amp; Net Worth reports, monthly budgets, FIRE planning, and a Bills Calendar on a single container.
  </p>

  <p>
    <a href="https://github.com/SUPERSEXTILLION">
      <img src="https://img.shields.io/badge/org-Supersextillion%20OSS-7fee64?style=flat-square&labelColor=171717" alt="Supersextillion OSS" />
    </a>
    <a href="https://github.com/SUPERSEXTILLION/mintrail/stargazers">
      <img src="https://img.shields.io/github/stars/SUPERSEXTILLION/mintrail?style=flat-square&color=7fee64&labelColor=171717" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/SUPERSEXTILLION/mintrail/network/members">
      <img src="https://img.shields.io/github/forks/SUPERSEXTILLION/mintrail?style=flat-square&color=3fe280&labelColor=171717" alt="GitHub Forks" />
    </a>
    <a href="https://github.com/SUPERSEXTILLION/mintrail/issues">
      <img src="https://img.shields.io/github/issues/SUPERSEXTILLION/mintrail?style=flat-square&color=9cbf93&labelColor=171717" alt="GitHub Issues" />
    </a>
    <a href="https://github.com/SUPERSEXTILLION/mintrail/commits/main">
      <img src="https://img.shields.io/github/last-commit/SUPERSEXTILLION/mintrail?style=flat-square&color=3fe280&labelColor=171717" alt="Last Commit" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-3fe280?style=flat-square&labelColor=171717" alt="License: MIT" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Python-3.12+-171717?style=flat-square&logo=python&logoColor=7fee64" alt="Python 3.12+" />
    <img src="https://img.shields.io/badge/FastAPI-0.115+-171717?style=flat-square&logo=fastapi&logoColor=3fe280" alt="FastAPI" />
    <img src="https://img.shields.io/badge/LangGraph-Multi--Agent-171717?style=flat-square&logo=langchain&logoColor=7fee64" alt="LangGraph" />
    <img src="https://img.shields.io/badge/AG--UI-1.0%20Generative%20UI-171717?style=flat-square&color=3fe280&labelColor=171717" alt="AG-UI 1.0" />
    <img src="https://img.shields.io/badge/React-19-171717?style=flat-square&logo=react&logoColor=3fe280" alt="React 19" />
    <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-171717?style=flat-square&logo=tailwindcss&logoColor=7fee64" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/SQLite-WAL%20+%20Litestream-171717?style=flat-square&logo=sqlite&logoColor=3fe280" alt="SQLite" />
    <img src="https://img.shields.io/badge/Terraform-GCP%20Cloud%20Run-171717?style=flat-square&logo=terraform&logoColor=7fee64" alt="Terraform" />
  </p>

  <p>
    <a href="https://supersextillion.github.io/mintrail/">
      <img src="https://img.shields.io/badge/Live%20Demo-Try%20Interactive%20App-7fee64?style=for-the-badge&labelColor=171717" alt="Try Live Interactive Demo" />
    </a>
  </p>

  <p>
    <a href="https://supersextillion.github.io/mintrail/"><strong>Live Demo</strong></a> &middot;
    <a href="#product-showcase"><strong>Screenshots</strong></a> &middot;
    <a href="#why-mintrail"><strong>Why Mintrail</strong></a> &middot;
    <a href="#architecture"><strong>Architecture</strong></a> &middot;
    <a href="#quickstart"><strong>Quickstart</strong></a> &middot;
    <a href="#cloud-deployment-terraform"><strong>Terraform Deploy</strong></a> &middot;
    <a href="#api-reference"><strong>API</strong></a> &middot;
    <a href="#security--privacy-policy"><strong>Security</strong></a> &middot;
    <a href="#contributing"><strong>Contributing</strong></a> &middot;
    <a href="#license"><strong>License</strong></a>
  </p>

  <br />

  <img src="assets/overview-dashboard.png" alt="Mintrail Overview Dashboard" width="100%" />
</div>

---

## Why Mintrail?

Most personal finance tools either force you to hand over live banking credentials to third-party aggregators, choke on multi-page Indian/international bank PDFs, double-count self-transfers and credit card payments, or completely ignore offline wealth (Fixed Deposits, RDs, physical Gold, Chits, EPF).

| Capability | Mintrail (OSS) | Manual Spreadsheets | SaaS Trackers | Bank Aggregators |
|---|:---:|:---:|:---:|:---:|
| **Zero third-party bank credentials** | Yes | Yes | Partial | No |
| **Balance-verified PDF / Excel / CSV OCR** | Yes (`0` paise delta) | Manual | Limited | N/A |
| **Universal LLM Gateway (Vertex, OpenAI, Claude, Local Ollama, Offline)** | Yes | N/A | Locked | N/A |
| **Zero double-counting (UTR transfer &amp; CRED pairing)** | Yes | Manual | Rare | Partial |
| **Full Assets &amp; Debts (Banks, Crypto, Property, Vehicles, Gold, Chits, Mortgages)** | Yes | Manual | Partial | No |
| **Multi-Currency Live FX Engine (10 currencies, exact Decimal USD-pivot)** | Yes | Manual | Paid | Partial |
| **Cashflow Sankey, Net Worth History, Money In/Out &amp; P&amp;L/Balance Sheet Reports** | Yes | Manual | Paid | No |
| **Financial Plan (Monthly Budgets, Wealth Goals &amp; FIRE Simulator)** | Yes | Manual | Paid | No |
| **Bills Calendar &amp; Auto-Detected Recurring Commitments** | Yes | Manual | Partial | Partial |
| **Daily Bookkeeping (Quick-Add, Split Transactions &amp; Dry-Run Rule Builder)** | Yes | Manual | Yes | Partial |
| **Human-in-the-Loop rules (tag once -> 0 tokens forever)** | Yes | N/A | Partial | Partial |
| **AG-UI Conversational Assistant (live SQLite tools + charts)** | Yes | No | Paid Add-on | No |
| **Self-hostable on 1 container ($0/mo Cloud Run tier)** | Yes | N/A | No | No |
| **Open Source (MIT License)** | Yes | N/A | No | No |

---

## Product Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Private Landing &amp; Owner Vault Sign-In</strong><br />
      <sub>Hardened local Argon2id vault authentication or Google OAuth 2.0 PKCE with email allowlist, PII-scrubbed RAM-only ingestion, and instant <code>?fixtures=1</code> demo mode.</sub>
      <br /><br />
      <img src="assets/landing-signin.png" alt="Mintrail Landing and Sign-In" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>2. Overview &amp; Cash-Flow Oscilloscope</strong><br />
      <sub>Live Net Worth, Inflow, True Spend (net of refunds), Savings Rate, Investments Added, and Category Donut across <code>7d</code> to <code>All</code> or custom ranges.</sub>
      <br /><br />
      <img src="assets/overview-dashboard.png" alt="Mintrail Overview Dashboard" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Reports: Interactive 4-Column Cashflow Sankey</strong><br />
      <sub>Traces every rupee from income sources through central cash flow into categories, investments, surplus, and top sub-merchants with live hover allocation readouts.</sub>
      <br /><br />
      <img src="assets/reports-sankey.png" alt="Mintrail Cashflow Sankey Report" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>4. Reports: Net Worth History &amp; Money In vs Out</strong><br />
      <sub>Historical Assets, decreasing Debt paydown, and Net Worth trajectory paired with diverging monthly Money In / Money Out bars, net cashline, P&amp;L, Balance Sheet, CSV &amp; Print/PDF.</sub>
      <br /><br />
      <img src="assets/reports-networth-flow.png" alt="Mintrail Net Worth and Money In Out Charts" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5. Wealth Plan: FIRE Simulator, Budgets &amp; Goals</strong><br />
      <sub>Inflation-adjusted Financial Independence simulator seeded from live net worth, monthly category spending guardrails with pace projections, and account-linked wealth goals.</sub>
      <br /><br />
      <img src="assets/plan-fire-budgets.png" alt="Mintrail Financial Plan, Budgets, Goals and FIRE Simulator" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>6. Interactive Monthly Bills Calendar &amp; Commitments</strong><br />
      <sub>Calendar and List views plotting recurring bills, EMIs, SIPs, subscriptions, and payroll onto exact due dates with a live Day Inspector and price-change alerts.</sub>
      <br /><br />
      <img src="assets/bills-calendar.png" alt="Mintrail Monthly Bills Calendar" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>7. Full-Range Calendar Spend Matrix &amp; Merchants</strong><br />
      <sub>365-day / 53-week GitHub-style daily spend matrix with hover spend readouts, Top Merchants, and Recurring Commitments summary.</sub>
      <br /><br />
      <img src="assets/overview-heatmap.png" alt="Mintrail Spend Heatmap and Merchants" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>8. Unified Balance Sheet: Multi-Currency Assets &amp; Debts Hub</strong><br />
      <sub>Assets vs Debts ratio bar across Banks, Crypto, Properties, Vehicles, Stocks, Mutual Funds, FDs, RDs, EPF, 24K Gold (<code>grams x rate</code>), Chits, Cards, Mortgages, and Loans with automatic multi-currency FX conversion into your base currency.</sub>
      <br /><br />
      <img src="assets/accounts-wealth.png" alt="Mintrail Accounts and Wealth" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>9. Canonical Transactions Ledger &amp; Split Transactions</strong><br />
      <sub>Search merchant/UPI remark/UTR, multi-filter by Debit/Credit/Account/Category/Type/Date/Review, sort by date or amount, Quick-Add manual entries, Split transactions across categories, inline tag, delete, and CSV export.</sub>
      <br /><br />
      <img src="assets/transactions-ledger.png" alt="Mintrail Transactions Ledger" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>10. Statement Ingestion &amp; HIL Review Inbox</strong><br />
      <sub>Drop password-protected PDFs or spreadsheets with live SSE progress streaming, balance-checksum verification, and merchant-grouped one-click rule learning.</sub>
      <br /><br />
      <img src="assets/imports-triage.png" alt="Mintrail Imports and Review Queue" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>11. Ask Mintrail (AG-UI Conversational Assistant)</strong><br />
      <sub>Centered popout assistant with live read-only SQLite tool calls, real token streaming across any LLM provider, AG-UI KPI grids, category bars, monthly charts, and GFM Markdown.</sub>
      <br /><br />
      <img src="assets/ask-ai-agui.png" alt="Mintrail Ask AI AG-UI Popout" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>12. Universal LLM Gateway, Live FX, Telemetry &amp; Rule Builder</strong><br />
      <sub>Switch between Vertex AI, Gemini API, OpenAI, Anthropic, Local Ollama, OpenRouter/LM Studio, or Offline Mode; refresh live multi-currency FX rates; inspect import + chat token costs; build/preview local rules; download and upload-restore lossless JSON backups.</sub>
      <br /><br />
      <img src="assets/settings-telemetry.png" alt="Mintrail Settings and AI Telemetry" width="100%" />
    </td>
  </tr>
</table>

---

## Core Accounting &amp; Engineering Guarantees

| Area | Guarantee |
|---|---|
| **Exact Money Math** | All currency values stored as integer minor units (`paise` / `cents`); zero floating-point drift across balances, analytics, and exports. |
| **Balance Checksum Verification** | Deterministic Python verifier enforces `Opening + Credits - Debits == Closing` and running-balance continuity; mismatched PDF chunks trigger targeted self-healing retries. |
| **Zero Double-Counting** | Canonical bank/card ledgers are separated from payment-app enrichment (CRED, PhonePe). Cross-bank self-transfers are paired via 12-digit UPI UTR or +/- 1-day fuzzy matching and excluded on both legs. |
| **Unpaired Credit Integrity** | Uploading a single bank statement accurately reflects external/untracked credits as inflow; uploading your second bank later automatically pairs matching transfers. |
| **Idempotent Re-Uploads** | Overlapping monthly and full-FY statements deduplicate cleanly by `(account_id, utr_ref, direction, amount_minor)` or canonical row hash. |
| **Design-System Invariants** | Automated Vitest checks enforce zero hex literals outside `web/src/styles/tokens.css` and zero unstyled native HTML select/checkbox/radio/date inputs. |

---

## Architecture

```mermaid
flowchart LR
    U["Statement Upload (PDF / XLSX / XLS / CSV / TXT)"] --> S["RAM-Only Decrypt & Multi-Page PII Scrubber"]
    S --> E["Parallel Multimodal Extraction (LangGraph)"]
    E --> V["Deterministic Balance-Checksum Verifier"]
    V -- "Delta != 0" --> R["Targeted Chunk Self-Heal Retry"]
    R --> V
    V -- "Verified" --> D["UTR & Row-Hash Deduplicator"]
    D --> C["Local Merchant Rules (0 Tokens) -> Fast Batch Tagger"]
    C --> M["Multi-Source Reconciler (Transfers, CRED, ACH, ATM, Recurring)"]
    M --> DB[("SQLite WAL + Litestream GCS")]
    DB --> UI["React 19 + Radix UI + Recharts Terminal"]
```

### Tech Stack

| Layer | Technologies |
|---|---|
| **Backend API** | FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, Python 3.12 |
| **Multi-Agent Pipeline &amp; LLM Gateway** | LangGraph + LangChain `init_chat_model` universal gateway (Vertex AI ADC, Google AI Studio, OpenAI, Anthropic, Local Ollama, LM Studio / vLLM / OpenRouter / LiteLLM Proxy, and Offline Rules-Only mode) |
| **Document Processing** | PyMuPDF (RAM-only decryption + multi-page bbox PII redaction including owner name &amp; postal address), `openpyxl`, `xlrd` |
| **Database &amp; Replication** | SQLite (WAL mode, 14 `user_id`-scoped &amp; FX tables via Alembic) + Litestream GCS replication |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Radix UI, Recharts, Vitest |
| **Infrastructure** | Multi-stage Docker, Docker Compose, Terraform (`hashicorp/google ~> 6.0`), GitHub Actions CI |

---

## Quickstart

### Prerequisites

- **Python 3.12+** (recommended: [uv](https://docs.astral.sh/uv/))
- **Node.js 20+** and `npm`
- **AI Provider (optional for CSV/XLSX offline mode; pick any one for PDF OCR &amp; Ask Mintrail):**
  - **Local Ollama (100% private, $0):** Run `ollama pull qwen2.5vl:7b && ollama pull qwen3:8b`, set `LLM_PROVIDER=ollama`
  - **Google Vertex AI (ADC, no static API key):** Run `gcloud auth application-default login` and set `GCP_PROJECT_ID`
  - **Cloud API Keys:** Set `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY` (with `LLM_PROVIDER=auto`)
  - **Any OpenAI-Compatible Gateway (LM Studio, vLLM, OpenRouter, LiteLLM):** Set `LLM_PROVIDER=openai_compatible` and `LLM_BASE_URL`
  - **Offline / Rules-Only Mode:** Leave all AI keys empty (or set `LLM_PROVIDER=none`) to import CSV/XLSX statements completely offline

### Option 1: Local Development

```bash
# 1. Clone and configure
git clone https://github.com/SUPERSEXTILLION/mintrail.git
cd mintrail
cp .env.example .env
# Edit .env to configure your preferred AI provider (or leave empty for offline CSV/XLSX mode)

# 2. Install backend + frontend dependencies and run migrations
cd backend && uv sync --extra dev && cd ..
cd web && npm ci && cd ..
cd backend && uv run alembic upgrade head && cd ..

# 3. Start backend (port 8000) and frontend dev server (port 5173)
make dev-backend
make dev-web
```

To run the production frontend directly from FastAPI (`http://localhost:8000`):

```bash
cd web && npm run build && cd ..
make dev-backend
```

> **Instant Offline Demo Mode:** Append `?fixtures=1` to any route (e.g., `http://localhost:8000/?fixtures=1`) to explore the entire UI with realistic synthetic Indian financial data without touching the database. Visit `/dev/kit` for the live Radix UI component gallery.

### Option 2: Docker Compose (Zero-GCP Local Self-Hosting)

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:8000` and create your owner vault on first launch.

<details>
<summary><strong>Environment Variables Reference (click to expand)</strong></summary>

| Variable | Default | Required | Description |
|---|---|:---:|---|
| `APP_NAME` | `Mintrail` | No | Display brand name returned by `/api/v1/auth/config` and `/api/v1/health` |
| `AUTH_MODE` | `local` | Yes | `local` (Argon2id password vault) or `google_oauth` (OIDC PKCE + allowlist) |
| `SESSION_SECRET` | dev fallback | Prod | 32+ char secret for `HttpOnly` signed session cookies (enforced in `production`) |
| `DATABASE_PATH` | `./data/app.db` | No | Path to SQLite WAL database file |
| `LLM_PROVIDER` | `auto` | No | `auto`, `vertex_ai`, `google_genai`, `openai`, `anthropic`, `ollama`, `openai_compatible`, or `none` |
| `GCP_PROJECT_ID` | `""` | Vertex | GCP project ID used by Google ADC for Vertex AI calls |
| `VERTEX_LOCATION` | `global` | No | Vertex AI endpoint region (`global`, `us-central1`, `asia-south1`, etc.) |
| `GOOGLE_API_KEY` | `""` | Gemini | Google AI Studio API key (`GEMINI_API_KEY` alias also accepted) |
| `OPENAI_API_KEY` | `""` | OpenAI | OpenAI API key (`openai:gpt-4o-mini`, `openai:gpt-4o`) |
| `ANTHROPIC_API_KEY` | `""` | Claude | Anthropic API key (`anthropic:claude-haiku-4-5`, `anthropic:claude-sonnet-4-5`) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama | Local Ollama server URL (`ollama:qwen2.5vl:7b`, `ollama:qwen3:8b`) |
| `LLM_BASE_URL` | `""` | Custom | Base URL for LM Studio, vLLM, OpenRouter, LiteLLM Proxy, Groq, or DeepSeek |
| `LLM_API_KEY` | `""` | Custom | Optional API key for `LLM_BASE_URL` |
| `GEMINI_MODEL_FAST` | `gemini-4-hydrogen` | No | Fast tier model (supports `provider:model` syntax for per-tier mixing) |
| `GEMINI_MODEL_VISION` | `gemini-4-argon` | No | Multimodal vision OCR model tier for PDF statements |
| `GEMINI_MODEL_ADVISOR` | `gemini-4-neon` | No | High-precision retry model tier for balance self-healing |
| `GOOGLE_CLIENT_ID` | `""` | OAuth | Google OAuth 2.0 Web Client ID (when `AUTH_MODE=google_oauth`) |
| `GOOGLE_CLIENT_SECRET` | `""` | OAuth | Google OAuth 2.0 Client Secret |
| `ALLOWED_EMAILS` | `""` | OAuth | Comma-separated allowlist of Google emails permitted to sign in |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | OAuth | External HTTPS base URL for OAuth callback redirect |
| `GCS_BUCKET` | `""` | Cloud | GCS bucket name enabling Litestream WAL replication and statement storage |
| `AUTO_PURGE_FILES` | `false` | No | Delete uploaded raw PDF/Excel files automatically after verified import |

</details>

---

## Cloud Deployment (Terraform)

Mintrail deploys to a single **GCP Cloud Run** container (`max-instances = 1`, scale-to-zero) with Litestream replicating SQLite WAL frames to a private GCS bucket.

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Fill in project_id, image, public_base_url, and allowed_emails

terraform init
terraform plan
terraform apply
```

### Estimated Personal Monthly Cloud Cost

| GCP Resource | Configuration | Typical Monthly Cost |
|---|---|---|
| **Cloud Run** | 1 vCPU, 1 GiB RAM, `min=0`, `max=1` (scale-to-zero) | **$0.00** (within Always Free tier) |
| **Cloud Storage (GCS)** | Private versioned bucket (~50 MB SQLite WAL + PDFs) | **~$0.01 - $0.05** |
| **Secret Manager** | 3 active secret versions (OAuth + session key) | **$0.00** (within free tier) |
| **Vertex AI (ADC)** | ~3-5 statements/month + interactive Ask AI chat | **~$0.10 - $0.50** |
| **Total** | Full self-hosted private wealth terminal | **< $1 / month** |

---

## API Reference

<details>
<summary><strong>REST &amp; SSE Endpoints (click to expand)</strong></summary>

| Domain | Endpoint | Purpose |
|---|---|---|
| **Health** | `GET /api/v1/health` | Service status, auth mode, app name |
| **Auth** | `GET /api/v1/auth/config` | Public auth configuration and first-run setup flag |
| **Auth** | `POST /api/v1/auth/local/setup` / `login` | Local Argon2id vault creation and sign-in |
| **Auth** | `GET /api/v1/auth/google/start` / `callback` | Google OAuth 2.0 PKCE login + `ALLOWED_EMAILS` check |
| **Auth** | `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` | Session profile &amp; logout |
| **Overview** | `GET /api/v1/overview?range=1Y` | KPIs, trend series, categories, top merchants, daily heatmap, recurring |
| **Reports** | `GET /api/v1/reports/summary?range=1Y` | 4-column Cashflow Sankey, Net Worth &amp; Debt history, Money In/Out, P&amp;L &amp; Balance Sheet |
| **Reports Export** | `GET /api/v1/reports/financial-statement.csv` | Executive Income Statement &amp; Balance Sheet CSV download |
| **Plan** | `GET /api/v1/plan/overview` | Monthly category budgets with live pace, wealth goals, and FIRE simulator baseline |
| **Plan CRUD** | `POST / DELETE /api/v1/plan/budgets`, `POST / PATCH / DELETE /api/v1/plan/goals` | Create/update monthly category budgets and account-linked financial goals |
| **Assistant (AG-UI)** | `POST /api/v1/advisor/stream` | AG-UI 1.0 SSE stream with live read-only DB tool calls, real token streaming &amp; generative UI blocks |
| **Assistant (JSON)** | `POST /api/v1/advisor/ask` | Fast-tier AI financial Q&amp;A over live vault metrics |
| **Accounts** | `GET / POST / PATCH / DELETE /api/v1/accounts` | Full Assets &amp; Debts CRUD (banks, crypto, property, vehicles, stocks, MFs, FDs, gold, chits, mortgages, loans) |
| **Transactions** | `GET / POST /api/v1/transactions` | Search, multi-filter, sort, pagination, manual entry &amp; totals |
| **Transactions** | `PATCH / DELETE /api/v1/transactions/{id}`, `POST /api/v1/transactions/{id}/split` | Inline category/type/merchant updates, deletion &amp; exact-sum multi-category split transactions |
| **Transactions** | `GET /api/v1/transactions/export.csv` | Download CSV-injection-safe canonical ledger (`mintrail-transactions.csv`) |
| **Categories** | `GET / POST /api/v1/categories` | System and custom category management |
| **Imports** | `POST /api/v1/imports/upload` | Upload PDF/XLSX/XLS/CSV/TXT statement (canonical or enrichment) |
| **Imports** | `GET /api/v1/imports/{id}/events` | Live Server-Sent Events (SSE) ingestion stage &amp; progress stream |
| **Review (HIL)** | `GET /api/v1/review-queue` | Merchant-grouped unknowns + suggested portfolio links |
| **Review (HIL)** | `POST /api/v1/review-queue/resolve` | Tag payee once, optionally save local rule, retroactively update matches |
| **Review (HIL)** | `POST /api/v1/review-queue/link-asset` | Approve or dismiss FD/RD/SIP/Gold/Chit portfolio links |
| **Recurring** | `GET /api/v1/recurring` | Auto-detected recurring outflows, inflows, and price-change flags |
| **Settings** | `GET / PATCH /api/v1/settings` | LLM provider/gateway routing, currency, FY start month, auto-purge &amp; ATM preferences |
| **Telemetry** | `GET /api/v1/settings/ai-costs` | Cumulative USD cost and per-model token usage breakdown (statement imports + Ask Mintrail chat) |
| **Multi-Currency FX** | `GET / PUT /api/v1/settings/fx-rates`, `POST /api/v1/settings/fx-rates/refresh` | Cached USD-pivot FX rates across 10 currencies, manual overrides &amp; keyless ECB/Frankfurter live refresh |
| **Rules &amp; Backup** | `GET / POST / DELETE /api/v1/rules`, `POST /api/v1/rules/preview`, `backup.json` &amp; `restore.json` | Deterministic merchant rules with dry-run preview &amp; lossless JSON vault backup/restore |

</details>

---

## Testing &amp; Quality Checks

```bash
# Backend unit & integration tests + Ruff lint
cd backend && ../.venv/bin/pytest -q && ../.venv/bin/ruff check .

# Frontend unit tests, design-system invariants & production build
cd web && npm test && npm run build

# Terraform configuration validation
terraform -chdir=infra/terraform validate
```

---

## Security &amp; Privacy Policy

Mintrail is engineered with a zero-trust, privacy-first stance for personal financial data:

- **Multi-Page Local PII Redaction:** Statement headers across every PDF page (owner name, postal address, PIN codes, email, phone, PAN, Aadhaar, CIF/CRN/CKYC, full account numbers) are scrubbed locally before AI extraction while keeping only the last-4 mask for account matching.
- **RAM-Only PDF Passwords:** Decryption passwords for protected statements are used strictly in memory and are never logged, stored in SQLite, or written to disk.
- **Flexible Zero-Key or Local AI:** Run 100% locally via Ollama / LM Studio, authenticate to GCP Vertex AI via Google ADC with zero static API keys, or bring your own OpenAI / Anthropic / Gemini API key.
- **Hardened Authentication &amp; Audit Trail:** OAuth 2.0 PKCE + constant-time CSRF state checks, `HttpOnly` / `SameSite=Lax` signed sessions, production secret fail-fast, `ALLOWED_EMAILS` allowlist enforcement, Argon2id password hashing, security headers (CSP, HSTS, `X-Frame-Options: DENY`), rate limiting, and transactional audit logging with secret redaction.
- **Source Auto-Purge &amp; Full Portability:** Enable automatic file deletion post-import in Settings and export/restore your vault anytime via lossless JSON or CSV.
- **Responsible Disclosure:** Do **not** open public GitHub issues for security vulnerabilities. Report vulnerabilities privately via GitHub Security Advisories or direct maintainer contact with reproduction details so a patch can be shipped before public disclosure.

---

## Contributing

Contributions are warmly welcomed across statement parsers, wealth asset types, UI polish, documentation, and tests.

### How to Contribute

1. **Fork** the repository and create a branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. **Respect Core Invariants:**
   - **Integer Minor-Unit Money:** Always compute and persist amounts in integer minor units (`amount_minor`). Never use `float` for totals or balances.
   - **Token-Only UI Colors:** Never put hex color literals outside `web/src/styles/tokens.css` (enforced by `web/src/colours.test.ts`).
   - **Designed Radix Controls Only:** Never add native `<select>`, `<input type="checkbox">`, `<input type="radio">`, or `<input type="date">` elements (enforced by `web/src/noNativeInputs.test.ts`).
   - **Zero Real PII:** Never commit real bank statements, `.env`, or SQLite databases; always use synthetic fixtures in tests.
3. **Verify Everything Locally:** Run `pytest`, `ruff check`, `vitest run`, and `npm run build` before opening your PR.
4. **Commit Style:** Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`).
5. **Open a Pull Request:** Describe the problem, your solution, and include before/after screenshots for UI changes.

### Code of Conduct

All contributors and community members are expected to foster a welcoming, respectful, and harassment-free environment across issues, pull requests, and discussions. Constructive technical feedback is encouraged; personal attacks or exclusionary behavior are not tolerated.

---

## Roadmap

- [x] Universal LangGraph LLM Gateway (Vertex AI ADC, Gemini API, OpenAI, Anthropic, Local Ollama, OpenAI-compatible &amp; Offline mode)
- [x] Cashflow Sankey, Net Worth History, Money In vs Money Out &amp; Executive P&amp;L / Balance Sheet Reports
- [x] Financial Plan: Monthly Category Budgets, Wealth Goals Tracker &amp; FIRE Projection Simulator
- [x] Monthly Bills Calendar View &amp; Expanded Assets/Debts (Crypto, Properties, Vehicles, Mortgages, Auto Loans)
- [x] Lossless JSON Vault Backup &amp; Upload Restore + Quick-Add &amp; Split Transactions
- [x] Multi-Currency Live FX Engine (10 currencies, exact Decimal USD-pivot conversion &amp; live ECB/Frankfurter refresh)
- [x] Full Merchant Rule Builder with Dry-Run Preview, Multi-Page PII Redaction &amp; Ask Mintrail Chat Token Telemetry
- [ ] Mutual fund CAMS/KFintech CAS importer with live AMFI/market pricing &amp; XIRR calculation
- [ ] Native MCP Server exposing read/write ledger tools to Claude Desktop, Cursor &amp; Antigravity
- [ ] Zero-credential local IMAP / Gmail transaction alert &amp; e-statement watcher
- [ ] Mobile PWA quick-entry drawer for daily cash-wallet expenses

---

## Repository Stats &amp; Contributors

<div align="center">
  <a href="https://github.com/SUPERSEXTILLION/mintrail/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=SUPERSEXTILLION/mintrail" alt="Mintrail Contributors" />
  </a>
</div>

<br />

- **Supersextillion OSS** ([github.com/SUPERSEXTILLION](https://github.com/SUPERSEXTILLION)) - Parent Open-Source Organization
- **Santosh Kumar G** ([@gsantoshkumar1999](https://github.com/gsantoshkumar1999)) - Creator &amp; Maintainer

If Mintrail saves you hours of monthly spreadsheet bookkeeping, consider giving the repository a **Star**!

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full terms.

> **Disclaimer:** Mintrail is an open-source personal bookkeeping and analytics tool provided for informational purposes only. It does not constitute financial, tax, or investment advice.
