<div align="center">
  <br />
  <a href="#mintline">
    <img src="web/public/logo-wordmark.svg" alt="Mintline" width="260" />
  </a>

  <h3>Self-Hosted Multi-Agent Personal Finance &amp; Wealth Terminal</h3>

  <p>
    <strong>Every rupee, bank, card, FD, RD, SIP, EPF, Gold gram, and Chit in one private terminal.</strong><br />
    Drop raw PDF, Excel, or CSV bank statements for balance-verified AI extraction, zero double-counting reconciliation,
    full-year spend analytics, and local-first wealth tracking on a single container.
  </p>

  <p>
    <a href="https://github.com/supersextillion-oss">
      <img src="https://img.shields.io/badge/org-Supersextillion%20OSS-7fee64?style=flat-square&labelColor=171717" alt="Supersextillion OSS" />
    </a>
    <a href="https://github.com/supersextillion-oss/mintline/stargazers">
      <img src="https://img.shields.io/github/stars/supersextillion-oss/mintline?style=flat-square&color=7fee64&labelColor=171717" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/supersextillion-oss/mintline/network/members">
      <img src="https://img.shields.io/github/forks/supersextillion-oss/mintline?style=flat-square&color=3fe280&labelColor=171717" alt="GitHub Forks" />
    </a>
    <a href="https://github.com/supersextillion-oss/mintline/issues">
      <img src="https://img.shields.io/github/issues/supersextillion-oss/mintline?style=flat-square&color=9cbf93&labelColor=171717" alt="GitHub Issues" />
    </a>
    <a href="https://github.com/supersextillion-oss/mintline/commits/main">
      <img src="https://img.shields.io/github/last-commit/supersextillion-oss/mintline?style=flat-square&color=3fe280&labelColor=171717" alt="Last Commit" />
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
    <a href="#product-showcase"><strong>Screenshots</strong></a> &middot;
    <a href="#why-mintline"><strong>Why Mintline</strong></a> &middot;
    <a href="#architecture"><strong>Architecture</strong></a> &middot;
    <a href="#quickstart"><strong>Quickstart</strong></a> &middot;
    <a href="#cloud-deployment-terraform"><strong>Terraform Deploy</strong></a> &middot;
    <a href="#api-reference"><strong>API</strong></a> &middot;
    <a href="#security--privacy-policy"><strong>Security</strong></a> &middot;
    <a href="#contributing"><strong>Contributing</strong></a> &middot;
    <a href="#license"><strong>License</strong></a>
  </p>

  <br />

  <img src="assets/overview-dashboard.png" alt="Mintline Overview Dashboard" width="100%" />
</div>

---

## Why Mintline?

Most personal finance tools either force you to hand over live banking credentials to third-party aggregators, choke on multi-page Indian/international bank PDFs, double-count self-transfers and credit card payments, or completely ignore offline wealth (Fixed Deposits, RDs, physical Gold, Chits, EPF).

| Capability | Mintline (OSS) | Manual Spreadsheets | SaaS Trackers | Bank Aggregators |
|---|:---:|:---:|:---:|:---:|
| **Zero third-party bank credentials** | Yes | Yes | Partial | No |
| **Balance-verified PDF / Excel / CSV OCR** | Yes (`0` paise delta) | Manual | Limited | N/A |
| **Zero double-counting (UTR transfer &amp; CRED pairing)** | Yes | Manual | Rare | Partial |
| **Offline wealth (FD, RD, Gold grams, Chits, EPF, Loans)** | Yes | Manual | Rare | No |
| **Human-in-the-Loop rules (tag once -> 0 tokens forever)** | Yes | N/A | Partial | Partial |
| **Interactive AI Financial Assistant** | Yes | No | Paid Add-on | No |
| **Self-hostable on 1 container ($0/mo Cloud Run tier)** | Yes | N/A | No | No |
| **Open Source (MIT License)** | Yes | N/A | No | No |

---

## Product Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Overview &amp; Cash-Flow Oscilloscope</strong><br />
      <sub>Live Net Worth, Inflow, True Spend (net of refunds), Savings Rate, Investments Added, and Category Donut across <code>7d</code> to <code>All</code> or custom ranges.</sub>
      <br /><br />
      <img src="assets/overview-dashboard.png" alt="Mintline Overview Dashboard" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>2. Full-Range Calendar Spend Matrix</strong><br />
      <sub>365-day / 53-week GitHub-style daily spend matrix with hover spend readouts, Top Merchants, and Recurring Commitments.</sub>
      <br /><br />
      <img src="assets/overview-heatmap.png" alt="Mintline Spend Heatmap and Merchants" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Unified Accounts &amp; Offline Wealth Hub</strong><br />
      <sub>Track Savings Banks, Credit Cards, Cash Wallets, FDs, RDs, Stocks, Mutual Funds, EPF, 24K Gold (<code>grams x rate</code>), Chits, and Loans.</sub>
      <br /><br />
      <img src="assets/accounts-wealth.png" alt="Mintline Accounts and Wealth" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>4. Canonical Transactions Ledger</strong><br />
      <sub>Search merchant/UPI remark/UTR, filter by Debit/Credit/Account/Category/Type/Date/Review, sort by date or amount, with inline tagging &amp; live totals.</sub>
      <br /><br />
      <img src="assets/transactions-ledger.png" alt="Mintline Transactions Ledger" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5. Statement Ingestion &amp; HIL Review Inbox</strong><br />
      <sub>Drop password-protected PDFs or spreadsheets with live SSE progress streaming, balance-checksum verification, and merchant-grouped one-click rule learning.</sub>
      <br /><br />
      <img src="assets/imports-triage.png" alt="Mintline Imports and Review Queue" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>6. Auto-Detected Recurring Commitments</strong><br />
      <sub>Detects monthly, quarterly, and yearly subscriptions, EMIs, SIPs, utilities, and payroll streams with automatic price-change alerts.</sub>
      <br /><br />
      <img src="assets/recurring-commitments.png" alt="Mintline Recurring Commitments" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>7. Ask Mintline (AG-UI Conversational Assistant)</strong><br />
      <sub>Centered popout assistant with live read-only SQLite tool calls, streaming AG-UI KPI grids, category bars, monthly charts, transaction tables, and GFM Markdown.</sub>
      <br /><br />
      <img src="assets/ask-ai-agui.png" alt="Mintline Ask AI AG-UI Popout" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>8. System Configuration, AI Cost Telemetry &amp; Local Rules</strong><br />
      <sub>Customize model routing tiers, auto-purge source files after verified import, inspect token cost telemetry, manage deterministic local rules, and download full JSON backups.</sub>
      <br /><br />
      <img src="assets/settings-telemetry.png" alt="Mintline Settings and AI Telemetry" width="100%" />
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
    U["Statement Upload (PDF / XLSX / XLS / CSV / TXT)"] --> S["RAM-Only Decrypt & Page-1 PII Scrubber"]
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
| **Multi-Agent Pipeline** | LangGraph, `google-genai` (Vertex AI via Google ADC; no static API keys) |
| **Document Processing** | PyMuPDF (RAM-only decryption + bbox PII redaction), `openpyxl`, `xlrd` |
| **Database &amp; Replication** | SQLite (WAL mode, 10 `user_id`-scoped tables) + Litestream GCS replication |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Radix UI, Recharts, Vitest |
| **Infrastructure** | Multi-stage Docker, Docker Compose, Terraform (`hashicorp/google ~> 6.0`) |

---

## Quickstart

### Prerequisites

- **Python 3.12+** (recommended: [uv](https://docs.astral.sh/uv/))
- **Node.js 20+** and `npm`
- **Google Cloud ADC** (for AI extraction and Ask AI chat):
  ```bash
  gcloud auth application-default login
  gcloud config set project YOUR_GCP_PROJECT_ID
  ```

### Option 1: Local Development

```bash
# 1. Clone and configure
git clone https://github.com/supersextillion-oss/mintline.git
cd mintline
cp .env.example .env
# Edit .env and set GCP_PROJECT_ID (and AUTH_MODE=local for local password login)

# 2. Install backend + frontend dependencies and run migrations
make install
make migrate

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

Open `http://localhost:8080` and create your owner vault on first launch.

<details>
<summary><strong>Environment Variables Reference (click to expand)</strong></summary>

| Variable | Default | Required | Description |
|---|---|:---:|---|
| `APP_NAME` | `Mintline` | No | Display brand name returned by `/api/v1/auth/config` and `/api/v1/health` |
| `AUTH_MODE` | `local` | Yes | `local` (Argon2id password vault) or `google_oauth` (OIDC PKCE + allowlist) |
| `SESSION_SECRET` | dev fallback | Prod | 32+ char secret for `HttpOnly` signed session cookies |
| `DATABASE_PATH` | `./data/app.db` | No | Path to SQLite WAL database file |
| `GCP_PROJECT_ID` | `""` | For AI | GCP project ID used by Google ADC for Vertex AI calls |
| `VERTEX_LOCATION` | `global` | No | Vertex AI endpoint region (`global`, `us-central1`, `asia-south1`, etc.) |
| `GEMINI_MODEL_FAST` | `gemini-4-hydrogen` | No | Lightweight model tier for Ask AI chat and batch categorization |
| `GEMINI_MODEL_VISION` | `gemini-4-argon` | No | Multimodal vision OCR model tier for PDF statements |
| `GEMINI_MODEL_RECONCILER` | `gemini-4-carbon` | No | Reconciliation model tier |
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

Mintline deploys to a single **GCP Cloud Run** container (`max-instances = 1`, scale-to-zero) with Litestream replicating SQLite WAL frames to a private GCS bucket.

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
| **Assistant (AG-UI)** | `POST /api/v1/advisor/stream` | AG-UI 1.0 SSE stream with live read-only DB tool calls &amp; generative UI blocks |
| **Assistant (JSON)** | `POST /api/v1/advisor/ask` | Fast-tier AI financial Q&amp;A over live vault metrics |
| **Accounts** | `GET / POST / PATCH / DELETE /api/v1/accounts` | Full portfolio CRUD (banks, cards, FD, RD, Gold, Chits, EPF, Loans) |
| **Transactions** | `GET /api/v1/transactions` | Search, multi-filter (direction, account, category, type, date, review), sort, pagination &amp; totals |
| **Transactions** | `PATCH /api/v1/transactions/{id}` | Inline category, type, merchant, and notes updates |
| **Transactions** | `GET /api/v1/transactions/export.csv` | Download full canonical ledger CSV (`mintline-transactions.csv`) |
| **Categories** | `GET / POST /api/v1/categories` | System and custom category management |
| **Imports** | `POST /api/v1/imports/upload` | Upload PDF/XLSX/XLS/CSV/TXT statement (canonical or enrichment) |
| **Imports** | `GET /api/v1/imports/{id}/events` | Live Server-Sent Events (SSE) ingestion stage &amp; progress stream |
| **Review (HIL)** | `GET /api/v1/review-queue` | Merchant-grouped unknowns + suggested portfolio links |
| **Review (HIL)** | `POST /api/v1/review-queue/resolve` | Tag payee once, optionally save local rule, retroactively update matches |
| **Review (HIL)** | `POST /api/v1/review-queue/link-asset` | Approve or dismiss FD/RD/SIP/Gold/Chit portfolio links |
| **Recurring** | `GET /api/v1/recurring` | Auto-detected recurring outflows, inflows, and price-change flags |
| **Settings** | `GET / PATCH /api/v1/settings` | Model routing, currency, FY start month, auto-purge &amp; ATM preferences |
| **Telemetry** | `GET /api/v1/settings/ai-costs` | Cumulative USD cost and per-model token usage breakdown |
| **Rules &amp; Backup** | `GET / DELETE /api/v1/rules`, `GET /api/v1/settings/backup.json` | Deterministic merchant rules &amp; full portable JSON vault export |

</details>

---

## Testing &amp; Quality Checks

```bash
# Backend unit & integration tests (28 tests) + Ruff lint
cd backend && ../.venv/bin/pytest -q && ../.venv/bin/ruff check app tests

# Frontend unit tests, design-system invariants (7 tests) & production build
cd web && npx vitest run && npm run build

# Terraform configuration validation
terraform -chdir=infra/terraform validate
```

---

## Security &amp; Privacy Policy

Mintline is engineered with a zero-trust, privacy-first stance for personal financial data:

- **Local PII Redaction:** Statement page-1 headers (account holder email, phone, CIF/CRN/CKYC, full account numbers) are scrubbed locally before AI extraction while keeping only the last-4 mask for account matching.
- **RAM-Only PDF Passwords:** Decryption passwords for protected statements are used strictly in memory and are never logged, stored in SQLite, or written to disk.
- **Zero Static AI API Keys:** Production and local AI calls authenticate exclusively via Google Application Default Credentials (ADC) / Cloud Run workload identity.
- **Hardened Authentication &amp; Audit Trail:** OAuth 2.0 PKCE + CSRF state cookies, `HttpOnly` / `SameSite=Lax` signed sessions, `ALLOWED_EMAILS` allowlist enforcement, Argon2id password hashing, and transactional audit logging with automatic secret redaction.
- **Source Auto-Purge &amp; Full Portability:** Enable automatic file deletion post-import in Settings and export your entire ledger anytime as JSON or CSV.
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

- [ ] Multi-currency live FX conversion for USD/EUR/GBP accounts and stocks
- [ ] Mutual fund CAS / NSDL consolidated statement importer with XIRR calculation
- [ ] Monthly category budgets with proactive overspend alerts
- [ ] Recurring bill due-date reminders and anomaly detection notifications
- [ ] Mobile PWA quick-entry form for daily cash-wallet expenses

---

## Repository Stats &amp; Contributors

<div align="center">
  <a href="https://github.com/supersextillion-oss/mintline/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=supersextillion-oss/mintline" alt="Mintline Contributors" />
  </a>
</div>

<br />

- **Supersextillion OSS** ([github.com/supersextillion-oss](https://github.com/supersextillion-oss)) - Parent Open-Source Organization
- **Santosh Kumar G** ([@gsantoshkumar1999](https://github.com/gsantoshkumar1999)) - Creator &amp; Maintainer

If Mintline saves you hours of monthly spreadsheet bookkeeping, consider giving the repository a **Star**!

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for full terms.

> **Disclaimer:** Mintline is an open-source personal bookkeeping and analytics tool provided for informational purposes only. It does not constitute financial, tax, or investment advice.
