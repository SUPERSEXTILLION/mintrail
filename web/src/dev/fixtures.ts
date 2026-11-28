import type {
  AccountItem,
  AccountsSummary,
  AiCostsData,
  AuthConfig,
  CategoryItem,
  FxRatesData,
  MerchantRuleItem,
  OverviewData,
  PlanOverviewData,
  RecurringItem,
  ReportsSummaryData,
  ReviewQueueData,
  StatementImportItem,
  TransactionItem,
  UserProfile,
  UserSettingsData,
} from "../lib/types";

export function isDemoBuild(): boolean {
  return import.meta.env.VITE_DEMO_MODE === "1";
}

export function isFixtureMode(): boolean {
  if (isDemoBuild()) return true;
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("fixtures") === "1";
}

export const FIXTURE_AUTH_CONFIG: AuthConfig = {
  app_name: "Mintrail",
  auth_mode: "google_oauth",
  show_public_landing: true,
  needs_setup: false,
  google_configured: true,
};

export const FIXTURE_USER: UserProfile = {
  id: 1,
  email: "demo.owner@example.com",
  display_name: "Demo Owner",
  avatar_url: null,
  default_currency: "INR",
  fy_start_month: 4,
  auto_purge_files: false,
  cash_withdrawal_as_expense: false,
};

export const FIXTURE_CATEGORIES: CategoryItem[] = [
  { id: 1, parent_id: null, name: "Food & Dining", kind: "expense", icon: "utensils", color_token: "ember", is_system: true },
  { id: 2, parent_id: null, name: "Groceries", kind: "expense", icon: "shopping-cart", color_token: "mint", is_system: true },
  { id: 3, parent_id: null, name: "Utilities & Bills", kind: "expense", icon: "zap", color_token: "med", is_system: true },
  { id: 4, parent_id: null, name: "Shopping & Apparel", kind: "expense", icon: "bag", color_token: "violet", is_system: true },
  { id: 5, parent_id: null, name: "Transport & Fuel", kind: "expense", icon: "car", color_token: "iris", is_system: true },
  { id: 6, parent_id: null, name: "Subscriptions & Software", kind: "expense", icon: "repeat", color_token: "iris", is_system: true },
  { id: 7, parent_id: null, name: "Healthcare & Pharmacy", kind: "expense", icon: "heart", color_token: "crit", is_system: true },
  { id: 8, parent_id: null, name: "Salary & Payroll", kind: "income", icon: "wallet", color_token: "mint", is_system: true },
  { id: 9, parent_id: null, name: "Investments & Savings", kind: "investment", icon: "pie-chart", color_token: "violet", is_system: true },
  { id: 10, parent_id: null, name: "Self Transfer", kind: "transfer", icon: "arrow-left-right", color_token: "iris", is_system: true },
];

export const FIXTURE_ACCOUNTS: { items: AccountItem[]; summary: AccountsSummary } = {
  items: [
    { id: 1, name: "Kotak 811 Savings", kind: "savings", institution: "Kotak Mahindra", account_mask: "1187", currency: "INR", is_liability: false, current_balance_minor: 4826010, balance_as_of: "2026-03-31", metadata: {}, is_archived: false, pending_links: 0 },
    { id: 2, name: "SBI Primary Savings", kind: "savings", institution: "State Bank of India", account_mask: "4749", currency: "INR", is_liability: false, current_balance_minor: 3341469, balance_as_of: "2026-03-31", metadata: {}, is_archived: false, pending_links: 0 },
    { id: 3, name: "HDFC Savings", kind: "savings", institution: "HDFC Bank", account_mask: "4236", currency: "INR", is_liability: false, current_balance_minor: 43137, balance_as_of: "2026-03-31", metadata: {}, is_archived: false, pending_links: 0 },
    { id: 4, name: "Cash Wallet", kind: "cash_wallet", institution: "Cash", account_mask: "", currency: "INR", is_liability: false, current_balance_minor: 420000, balance_as_of: "2026-03-31", metadata: {}, is_archived: false, pending_links: 0 },
    { id: 5, name: "HDFC Millennia CC", kind: "credit_card", institution: "HDFC Bank", account_mask: "8853", currency: "INR", is_liability: true, current_balance_minor: 1450000, balance_as_of: "2026-03-31", metadata: { limit_minor: 20000000 }, is_archived: false, pending_links: 0 },
    { id: 6, name: "SBI Term Deposit STDR", kind: "fd", institution: "State Bank of India", account_mask: "1012", currency: "INR", is_liability: false, current_balance_minor: 39000000, balance_as_of: "2026-03-31", metadata: { principal_minor: 39000000, interest_rate_bps: 710, maturity_date: "2026-08-01" }, is_archived: false, pending_links: 1 },
    { id: 7, name: "SBI Monthly RD", kind: "rd", institution: "State Bank of India", account_mask: "5577", currency: "INR", is_liability: false, current_balance_minor: 5000000, balance_as_of: "2026-03-31", metadata: { installment_minor: 1000000, interest_rate_bps: 680 }, is_archived: false, pending_links: 0 },
    { id: 8, name: "Groww Equity SIPs", kind: "mutual_fund", institution: "Groww", account_mask: "", currency: "INR", is_liability: false, current_balance_minor: 18500000, balance_as_of: "2026-03-31", metadata: { invested_minor: 15800000 }, is_archived: false, pending_links: 0 },
    { id: 9, name: "EPF Account", kind: "epf", institution: "EPFO", account_mask: "", currency: "INR", is_liability: false, current_balance_minor: 24200000, balance_as_of: "2026-03-31", metadata: { interest_rate_bps: 825 }, is_archived: false, pending_links: 0 },
    { id: 10, name: "24K Physical & Scheme Gold", kind: "gold", institution: "Offline Vault", account_mask: "", currency: "INR", is_liability: false, current_balance_minor: 19500000, converted_balance_minor: 19500000, base_currency: "INR", balance_as_of: "2026-03-31", metadata: { weight_grams: 26, purity_karat: 24, manual_rate_per_gram_minor: 750000 }, is_archived: false, pending_links: 1 },
    { id: 11, name: "Family Chit Group", kind: "chit", institution: "Local Organizer", account_mask: "", currency: "INR", is_liability: false, current_balance_minor: 7200000, converted_balance_minor: 7200000, base_currency: "INR", balance_as_of: "2026-03-31", metadata: { total_pot_minor: 12000000, monthly_installment_minor: 600000, tenure_months: 20, paid_months: 12 }, is_archived: false, pending_links: 0 },
    { id: 12, name: "Course EMI Loan", kind: "loan", institution: "Aditya Birla Finance", account_mask: "", currency: "INR", is_liability: true, current_balance_minor: 6776000, converted_balance_minor: 6776000, base_currency: "INR", balance_as_of: "2026-03-31", metadata: { emi_minor: 677600, interest_rate_bps: 1100 }, is_archived: false, pending_links: 0 },
    { id: 13, name: "IBKR US Tech ETFs", kind: "stock", institution: "Interactive Brokers", account_mask: "3104", currency: "USD", is_liability: false, current_balance_minor: 450000, converted_balance_minor: 38025000, base_currency: "INR", balance_as_of: "2026-03-31", metadata: {}, is_archived: false, pending_links: 0 },
    { id: 14, name: "Ledger BTC Vault", kind: "crypto", institution: "Self-Custody", account_mask: "", currency: "USD", is_liability: false, current_balance_minor: 280000, converted_balance_minor: 23660000, base_currency: "INR", balance_as_of: "2026-03-31", metadata: { symbol: "BTC", quantity: 0.032, unit_price_minor: 8750000 }, is_archived: false, pending_links: 0 },
  ],
  summary: {
    base_currency: "INR",
    total_assets_minor: 183715616,
    total_liabilities_minor: 8226000,
    net_worth_minor: 175489616,
    debt_to_asset_pct: 4.5,
    liquid_minor: 8630616,
    fixed_income_minor: 44000000,
    market_minor: 56525000,
    crypto_minor: 23660000,
    property_vehicle_minor: 0,
    offline_retirement_minor: 50900000,
    liabilities_minor: 8226000,
  },
};

export const FIXTURE_OVERVIEW: OverviewData = {
  range: { label: "1M", from: "2026-03-01", to: "2026-03-31", bucket: "day" },
  kpis: {
    net_worth_minor: 113804616,
    total_assets_minor: 122030616,
    total_liabilities_minor: 8226000,
    inflow_minor: 7466100,
    true_spend_minor: 2845000,
    refunds_minor: 187600,
    net_savings_minor: 4621100,
    savings_rate_pct: 61.9,
    investments_minor: 2200000,
    transfers_minor: 5050000,
    cash_withdrawals_minor: 1100000,
    prev: {
      inflow_minor: 7456100,
      true_spend_minor: 3214000,
      net_savings_minor: 4242100,
      savings_rate_pct: 56.9,
      investments_minor: 1800000,
    },
  },
  trend: [
    { bucket: "2026-03-01", inflow_minor: 7466100, outflow_minor: 485000, net_minor: 6981100, investment_minor: 1000000 },
    { bucket: "2026-03-07", inflow_minor: 0, outflow_minor: 312000, net_minor: -312000, investment_minor: 600000 },
    { bucket: "2026-03-14", inflow_minor: 0, outflow_minor: 768000, net_minor: -768000, investment_minor: 600000 },
    { bucket: "2026-03-21", inflow_minor: 0, outflow_minor: 540000, net_minor: -540000, investment_minor: 0 },
    { bucket: "2026-03-28", inflow_minor: 0, outflow_minor: 740000, net_minor: -740000, investment_minor: 0 },
  ],
  categories: [
    { category_id: 1, name: "Food & Dining", color_token: "ember", amount_minor: 812000, count: 24 },
    { category_id: 2, name: "Groceries", color_token: "mint", amount_minor: 648000, count: 19 },
    { category_id: 4, name: "Shopping & Apparel", color_token: "violet", amount_minor: 590000, count: 6 },
    { category_id: 3, name: "Utilities & Bills", color_token: "med", amount_minor: 342000, count: 5 },
    { category_id: 5, name: "Transport & Fuel", color_token: "iris", amount_minor: 285000, count: 7 },
    { category_id: 6, name: "Subscriptions & Software", color_token: "iris", amount_minor: 168000, count: 4 },
  ],
  top_merchants: [
    { merchant: "Swiggy Food & Dineout", amount_minor: 412000, count: 11, category: "Food & Dining" },
    { merchant: "Blinkit", amount_minor: 389000, count: 7, category: "Groceries" },
    { merchant: "The Souled Store", amount_minor: 325000, count: 2, category: "Shopping & Apparel" },
    { merchant: "Lenskart", amount_minor: 310000, count: 1, category: "Shopping & Apparel" },
    { merchant: "BP Petrol Pump", amount_minor: 158000, count: 4, category: "Transport & Fuel" },
  ],
  heatmap: Array.from({ length: 28 }, (_, i) => ({
    date: `2026-03-${String(i + 1).padStart(2, "0")}`,
    amount_minor: ((i * 73913) % 240000) + 18000,
  })),
  recurring_summary: {
    active_count: 6,
    monthly_commitment_minor: 2158400,
    upcoming: [
      { id: 1, merchant_clean: "SBI Monthly RD", cadence: "monthly", typical_amount_minor: 1000000, next_expected_date: "2026-04-15", price_changed: false },
      { id: 2, merchant_clean: "Course EMI", cadence: "monthly", typical_amount_minor: 677600, next_expected_date: "2026-04-05", price_changed: false },
      { id: 3, merchant_clean: "Claude AI Subscription", cadence: "monthly", typical_amount_minor: 214700, next_expected_date: "2026-04-02", price_changed: true },
      { id: 4, merchant_clean: "LIC Premium", cadence: "monthly", typical_amount_minor: 172500, next_expected_date: "2026-04-07", price_changed: false },
    ],
  },
  meta: {
    needs_review_count: 14,
    account_count: 12,
    transaction_count: 184,
  },
};

export const FIXTURE_TRANSACTIONS: TransactionItem[] = [
  { id: 101, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-31", txn_time: "22:16", direction: "debit", amount_minor: 17500, running_balance_minor: 4862110, txn_type: "expense", raw_narration: "UPI/SWIGGY/645607190912/Paid via CRED", merchant_clean: "Swiggy", enrichment_title: "Swiggy Food", upi_remark: "Paid via CRED", payment_channel: "upi", utr_ref: "609070479048", category_id: 1, category_name: "Food & Dining", category_color: "ember", categorized_by: "ai", confidence: 0.97, needs_review: false, transfer_group_id: null, linked_asset_account_id: null, notes: "" },
  { id: 102, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-31", txn_time: "21:07", direction: "debit", amount_minor: 3553200, running_balance_minor: 4879610, txn_type: "transfer", raw_narration: "UPI/CRED Club/645603179244/payment on CRED", merchant_clean: "CRED Club", enrichment_title: "HDFC MILLENNIA 8853", upi_remark: "payment on CRED", payment_channel: "upi", utr_ref: "609064929482", category_id: 10, category_name: "Self Transfer", category_color: "iris", categorized_by: "ai", confidence: 0.94, needs_review: false, transfer_group_id: "trf-cc-1", linked_asset_account_id: 5, notes: "CRED coin discount delta 28 INR" },
  { id: 103, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-31", txn_time: "09:10", direction: "credit", amount_minor: 7466100, running_balance_minor: 8432810, txn_type: "income", raw_narration: "MAR 2026 PAYROLL", merchant_clean: "Monthly Payroll", enrichment_title: null, upi_remark: "", payment_channel: "neft", utr_ref: "FCM260331", category_id: 8, category_name: "Salary & Payroll", category_color: "mint", categorized_by: "rule", confidence: 1.0, needs_review: false, transfer_group_id: null, linked_asset_account_id: null, notes: "" },
  { id: 104, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-26", txn_time: "21:37", direction: "debit", amount_minor: 84000, running_balance_minor: 1463810, txn_type: "expense", raw_narration: "UPI/Blinkit/645119329882/PayviaRazorpay", merchant_clean: "Blinkit", enrichment_title: "Blinkit Groceries", upi_remark: "PayviaRazorpay", payment_channel: "upi", utr_ref: "608514647676", category_id: 2, category_name: "Groceries", category_color: "mint", categorized_by: "ai", confidence: 0.98, needs_review: false, transfer_group_id: null, linked_asset_account_id: null, notes: "" },
  { id: 105, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-14", txn_time: "14:01", direction: "debit", amount_minor: 22000, running_balance_minor: 337485, txn_type: "expense", raw_narration: "UPI/BP Petrol Pump/643904346197/petrol", merchant_clean: "BP Petrol Pump", enrichment_title: null, upi_remark: "petrol", payment_channel: "upi", utr_ref: "607319576314", category_id: 5, category_name: "Transport & Fuel", category_color: "iris", categorized_by: "rule", confidence: 1.0, needs_review: false, transfer_group_id: null, linked_asset_account_id: null, notes: "" },
  { id: 106, account_id: 2, account_name: "SBI Primary Savings", txn_date: "2026-03-01", txn_time: "09:13", direction: "credit", amount_minor: 4000000, running_balance_minor: 7678222, txn_type: "transfer", raw_narration: "DEP TFR UPI/CR/642622986378/SELF/saving", merchant_clean: "Self Transfer", enrichment_title: null, upi_remark: "saving", payment_channel: "upi", utr_ref: "642622986378", category_id: 10, category_name: "Self Transfer", category_color: "iris", categorized_by: "ai", confidence: 0.99, needs_review: false, transfer_group_id: "trf-self-1", linked_asset_account_id: null, notes: "" },
  { id: 107, account_id: 1, account_name: "Kotak 811 Savings", txn_date: "2026-03-12", txn_time: "09:10", direction: "debit", amount_minor: 8000, running_balance_minor: 654085, txn_type: "expense", raw_narration: "UPI/LOCAL DAIRY VENDOR/643713960534/milk", merchant_clean: "Local Dairy Vendor", enrichment_title: null, upi_remark: "milk", payment_channel: "upi", utr_ref: "607152504544", category_id: null, category_name: "Uncategorized", category_color: "med", categorized_by: "ai", confidence: 0.52, needs_review: true, transfer_group_id: null, linked_asset_account_id: null, notes: "" },
];

export const FIXTURE_IMPORTS: StatementImportItem[] = [
  { id: 1, account_id: 1, source_role: "canonical_ledger", provider: "Kotak Mahindra Bank", file_name: "kotak_fy25_26.pdf", file_format: "pdf", period_start: "2025-04-01", period_end: "2026-03-31", opening_balance_minor: 6227571, closing_balance_minor: 4826010, balance_verified: true, balance_delta_minor: 0, status: "completed", stage: "completed", progress_pct: 100, rows_inserted: 604, rows_skipped_dedup: 0, rows_flagged_review: 11, token_usage: { "gemini-4-argon": { input_tokens: 48200, output_tokens: 18400 }, "gemini-4-hydrogen": { input_tokens: 14200, output_tokens: 4100 } }, estimated_cost_usd: 0.0457, warnings: [], error_message: null, created_at: "2026-03-31T18:10:00Z" },
  { id: 2, account_id: 2, source_role: "canonical_ledger", provider: "State Bank of India", file_name: "sbi_fy25_26.pdf", file_format: "pdf", period_start: "2025-04-01", period_end: "2026-03-31", opening_balance_minor: 4787149, closing_balance_minor: 3341469, balance_verified: true, balance_delta_minor: 0, status: "completed", stage: "completed", progress_pct: 100, rows_inserted: 295, rows_skipped_dedup: 0, rows_flagged_review: 3, token_usage: { "gemini-4-argon": { input_tokens: 52100, output_tokens: 14200 }, "gemini-4-neon": { input_tokens: 6400, output_tokens: 1800 } }, estimated_cost_usd: 0.0721, warnings: [], error_message: null, created_at: "2026-03-31T18:14:00Z" },
  { id: 3, account_id: null, source_role: "enrichment", provider: "CRED", file_name: "cred_fy25_26.pdf", file_format: "pdf", period_start: "2025-04-01", period_end: "2026-03-31", opening_balance_minor: null, closing_balance_minor: null, balance_verified: true, balance_delta_minor: 0, status: "completed", stage: "completed", progress_pct: 100, rows_inserted: 612, rows_skipped_dedup: 18, rows_flagged_review: 0, token_usage: { "gemini-4-argon": { input_tokens: 84000, output_tokens: 21000 } }, estimated_cost_usd: 0.0588, warnings: [], error_message: null, created_at: "2026-03-31T18:20:00Z" },
];

export const FIXTURE_REVIEW_QUEUE: ReviewQueueData = {
  merchant_groups: [
    { merchant_clean: "Local Dairy Vendor", count: 18, total_amount_minor: 142800, sample_remarks: ["milk", "curd", "milk paneer"], sample_dates: ["2026-03-14", "2026-03-12", "2026-03-05"], suggested_category_id: 2, transaction_ids: [107] },
    { merchant_clean: "Family Monthly Support", count: 12, total_amount_minor: 4800000, sample_remarks: ["march", "february", "jan 26"], sample_dates: ["2026-03-01", "2026-02-11", "2025-12-31"], suggested_category_id: null, transaction_ids: [108] },
    { merchant_clean: "Razorpay Checkout", count: 4, total_amount_minor: 1141800, sample_remarks: ["PayviaRazorpay"], sample_dates: ["2026-03-31", "2026-03-01"], suggested_category_id: 4, transaction_ids: [109] },
  ],
  suggested_asset_links: [
    { transaction_id: 201, txn_date: "2026-03-01", merchant_clean: "SBI Term Deposit", raw_narration: "WDL TFR Debit account for STDR 0044966270824", amount_minor: 5000000, direction: "debit", suggested_asset_account_id: 6, suggested_asset_name: "SBI Term Deposit STDR" },
    { transaction_id: 202, txn_date: "2026-03-01", merchant_clean: "Gold Scheme Deposit", raw_narration: "UPI/SHREE SAI GOLD/saigold monthly", amount_minor: 1000000, direction: "debit", suggested_asset_account_id: 10, suggested_asset_name: "24K Physical & Scheme Gold" },
  ],
};

export const FIXTURE_RECURRING: { monthly_commitment_minor: number; items: RecurringItem[] } = {
  monthly_commitment_minor: 2158400,
  items: [
    { id: 1, merchant_clean: "Monthly Payroll", category_id: 8, category_name: "Salary & Payroll", direction: "credit", cadence: "monthly", typical_amount_minor: 7466100, last_amount_minor: 7466100, occurrence_count: 12, last_seen_date: "2026-03-31", next_expected_date: "2026-04-30", price_changed: false, status: "active" },
    { id: 2, merchant_clean: "SBI Monthly RD", category_id: 9, category_name: "Investments & Savings", direction: "debit", cadence: "monthly", typical_amount_minor: 1000000, last_amount_minor: 1000000, occurrence_count: 5, last_seen_date: "2026-03-15", next_expected_date: "2026-04-15", price_changed: false, status: "active" },
    { id: 3, merchant_clean: "Course EMI", category_id: 6, category_name: "Loan EMI", direction: "debit", cadence: "monthly", typical_amount_minor: 677600, last_amount_minor: 677600, occurrence_count: 11, last_seen_date: "2026-03-05", next_expected_date: "2026-04-05", price_changed: false, status: "active" },
    { id: 4, merchant_clean: "Claude AI Subscription", category_id: 6, category_name: "Subscriptions & Software", direction: "debit", cadence: "monthly", typical_amount_minor: 185000, last_amount_minor: 214731, occurrence_count: 4, last_seen_date: "2026-03-02", next_expected_date: "2026-04-02", price_changed: true, status: "active" },
    { id: 5, merchant_clean: "LIC Premium", category_id: 9, category_name: "Insurance", direction: "debit", cadence: "monthly", typical_amount_minor: 172500, last_amount_minor: 172500, occurrence_count: 12, last_seen_date: "2026-03-07", next_expected_date: "2026-04-07", price_changed: false, status: "active" },
    { id: 6, merchant_clean: "Bangalore Water (BWSSB)", category_id: 3, category_name: "Utilities & Bills", direction: "debit", cadence: "monthly", typical_amount_minor: 58500, last_amount_minor: 58500, occurrence_count: 9, last_seen_date: "2026-02-20", next_expected_date: "2026-03-22", price_changed: false, status: "active" },
  ],
};

export const FIXTURE_RULES: MerchantRuleItem[] = [
  { id: 1, match_field: "merchant_clean", match_type: "contains", pattern: "Swiggy", category_id: 1, txn_type_override: null, linked_asset_account_id: null, priority: 100, created_from_review: false },
  { id: 2, match_field: "upi_remark", match_type: "contains", pattern: "petrol", category_id: 5, txn_type_override: null, linked_asset_account_id: null, priority: 100, created_from_review: true },
];

export const FIXTURE_SETTINGS: UserSettingsData = {
  default_currency: "INR",
  fy_start_month: 4,
  auto_purge_files: false,
  cash_withdrawal_as_expense: false,
  models: {
    fast: "vertex_ai:gemini-4-hydrogen",
    vision: "vertex_ai:gemini-4-argon",
    reconciler: "vertex_ai:gemini-4-carbon",
    advisor: "vertex_ai:gemini-4-neon",
  },
  llm_provider: "auto",
  active_provider: "vertex_ai",
  ai_configured: true,
  llm_base_url: "",
  providers: {
    vertex_ai: true,
    google_genai: false,
    openai: false,
    anthropic: false,
    ollama: true,
    openai_compatible: false,
  },
  provider_presets: {
    vertex_ai: {
      fast: "vertex_ai:gemini-4-hydrogen",
      vision: "vertex_ai:gemini-4-argon",
      reconciler: "vertex_ai:gemini-4-carbon",
      advisor: "vertex_ai:gemini-4-neon",
    },
    ollama: {
      fast: "ollama:qwen3:8b",
      vision: "ollama:qwen2.5vl:7b",
      reconciler: "ollama:qwen3:8b",
      advisor: "ollama:qwen3:8b",
    },
  },
  vertex_configured: true,
  gcp_project_id: "demo-gcp-project",
  vertex_location: "global",
};

export const FIXTURE_AI_COSTS: AiCostsData = {
  total_estimated_cost_usd: 0.1908,
  import_count: 3,
  chat_count: 12,
  chat_cost_usd: 0.0142,
  by_model: {
    "gemini-4-argon": { input_tokens: 184300, output_tokens: 53600 },
    "gemini-4-hydrogen": { input_tokens: 14200, output_tokens: 4100 },
    "gemini-4-neon": { input_tokens: 6400, output_tokens: 1800 },
  },
  recent: [
    { id: 3, file_name: "cred_fy25_26.pdf", rows_inserted: 612, estimated_cost_usd: 0.0588, created_at: "2026-03-31T18:20:00Z" },
    { id: 2, file_name: "sbi_fy25_26.pdf", rows_inserted: 295, estimated_cost_usd: 0.0721, created_at: "2026-03-31T18:14:00Z" },
    { id: 1, file_name: "kotak_fy25_26.pdf", rows_inserted: 604, estimated_cost_usd: 0.0457, created_at: "2026-03-31T18:10:00Z" },
  ],
};

export const FIXTURE_FX_RATES: FxRatesData = {
  base_currency: "INR",
  supported_currencies: ["INR", "USD", "EUR", "GBP", "AED", "SGD", "CAD", "AUD", "JPY", "CHF"],
  rates: [
    { currency: "INR", rate_per_usd: "84.5000", rate_to_base: "1.0000", source: "default", updated_at: null },
    { currency: "USD", rate_per_usd: "1.0000", rate_to_base: "84.5000", source: "default", updated_at: null },
    { currency: "EUR", rate_per_usd: "0.9200", rate_to_base: "91.8478", source: "default", updated_at: null },
    { currency: "GBP", rate_per_usd: "0.7900", rate_to_base: "106.9620", source: "default", updated_at: null },
    { currency: "AED", rate_per_usd: "3.6725", rate_to_base: "23.0088", source: "default", updated_at: null },
    { currency: "SGD", rate_per_usd: "1.3400", rate_to_base: "63.0597", source: "default", updated_at: null },
    { currency: "CAD", rate_per_usd: "1.3900", rate_to_base: "60.7914", source: "default", updated_at: null },
    { currency: "AUD", rate_per_usd: "1.5300", rate_to_base: "55.2288", source: "default", updated_at: null },
    { currency: "JPY", rate_per_usd: "154.0000", rate_to_base: "0.5487", source: "default", updated_at: null },
    { currency: "CHF", rate_per_usd: "0.8800", rate_to_base: "96.0227", source: "default", updated_at: null },
  ],
};

export const FIXTURE_REPORTS: ReportsSummaryData = {
  range: { label: "1Y", from: "2025-04-01", to: "2026-03-31" },
  sankey: {
    inflows: [
      { name: "Salary & Payroll", amount_minor: 89593200 },
      { name: "Freelance Consulting", amount_minor: 14500000 },
      { name: "Investment Income", amount_minor: 4280000 },
      { name: "Cashback & Rewards", amount_minor: 620000 },
    ],
    total_inflow_minor: 108993200,
    total_spend_minor: 42150000,
    investments_minor: 26400000,
    surplus_minor: 40443200,
    net_savings_minor: 66843200,
    categories: [
      { name: "Housing & Utilities", color_token: "crit", amount_minor: 14800000, count: 24 },
      { name: "Food & Dining", color_token: "ember", amount_minor: 9850000, count: 142 },
      { name: "Shopping", color_token: "iris", amount_minor: 7420000, count: 58 },
      { name: "Travel & Commute", color_token: "cyan", amount_minor: 5880000, count: 44 },
      { name: "Subscriptions & Software", color_token: "violet", amount_minor: 4200000, count: 28 },
    ],
    sub_items: [
      { parent: "Housing & Utilities", name: "Apartment Rent", amount_minor: 10800000, color_token: "crit" },
      { parent: "Housing & Utilities", name: "BESCOM & Fiber", amount_minor: 4000000, color_token: "crit" },
      { parent: "Food & Dining", name: "Swiggy Instamart", amount_minor: 5200000, color_token: "ember" },
      { parent: "Food & Dining", name: "Zomato Dining", amount_minor: 4650000, color_token: "ember" },
      { parent: "Shopping", name: "Amazon Pay", amount_minor: 4820000, color_token: "iris" },
      { parent: "Travel & Commute", name: "IndiGo & Uber", amount_minor: 3900000, color_token: "cyan" },
    ],
  },
  money_in_out: [
    { month: "2025-10", inflow_minor: 8600000, outflow_minor: 3650000, investment_minor: 2000000, net_minor: 4950000, savings_rate_pct: 57.6 },
    { month: "2025-11", inflow_minor: 9200000, outflow_minor: 4120000, investment_minor: 2200000, net_minor: 5080000, savings_rate_pct: 55.2 },
    { month: "2025-12", inflow_minor: 9800000, outflow_minor: 4850000, investment_minor: 2200000, net_minor: 4950000, savings_rate_pct: 50.5 },
    { month: "2026-01", inflow_minor: 8900000, outflow_minor: 3420000, investment_minor: 2400000, net_minor: 5480000, savings_rate_pct: 61.6 },
    { month: "2026-02", inflow_minor: 9100000, outflow_minor: 3290000, investment_minor: 2200000, net_minor: 5810000, savings_rate_pct: 63.8 },
    { month: "2026-03", inflow_minor: 9450000, outflow_minor: 3580000, investment_minor: 2500000, net_minor: 5870000, savings_rate_pct: 62.1 },
  ],
  net_worth: {
    current_minor: 185400000,
    change_minor: 32140000,
    change_pct: 21.0,
    series: [
      { month: "2025-10", assets_minor: 162400000, liabilities_minor: 9140000, net_worth_minor: 153260000 },
      { month: "2025-11", assets_minor: 167200000, liabilities_minor: 8900000, net_worth_minor: 158300000 },
      { month: "2025-12", assets_minor: 171800000, liabilities_minor: 8550000, net_worth_minor: 163250000 },
      { month: "2026-01", assets_minor: 177600000, liabilities_minor: 8300000, net_worth_minor: 169300000 },
      { month: "2026-02", assets_minor: 184200000, liabilities_minor: 8050000, net_worth_minor: 176150000 },
      { month: "2026-03", assets_minor: 193200000, liabilities_minor: 7800000, net_worth_minor: 185400000 },
    ],
  },
  income_statement: {
    inflow_minor: 108993200,
    true_spend_minor: 42150000,
    refunds_minor: 840000,
    investments_minor: 26400000,
    net_savings_minor: 66843200,
    savings_rate_pct: 61.3,
    income_rows: [
      { name: "Salary & Payroll", amount_minor: 89593200 },
      { name: "Freelance Consulting", amount_minor: 14500000 },
      { name: "Investment Income", amount_minor: 4280000 },
      { name: "Cashback & Rewards", amount_minor: 620000 },
    ],
    expense_rows: [
      { name: "Housing & Utilities", color_token: "crit", amount_minor: 14800000, count: 24 },
      { name: "Food & Dining", color_token: "ember", amount_minor: 9850000, count: 142 },
      { name: "Shopping", color_token: "iris", amount_minor: 7420000, count: 58 },
      { name: "Travel & Commute", color_token: "cyan", amount_minor: 5880000, count: 44 },
      { name: "Subscriptions & Software", color_token: "violet", amount_minor: 4200000, count: 28 },
    ],
  },
  balance_sheet: {
    summary: {
      total_assets_minor: 193200000,
      total_liabilities_minor: 7800000,
      net_worth_minor: 185400000,
      debt_to_asset_pct: 4.0,
      liquid_minor: 41200000,
      fixed_income_minor: 62000000,
      market_minor: 54000000,
      crypto_minor: 12000000,
      property_vehicle_minor: 14000000,
      offline_retirement_minor: 10000000,
      liabilities_minor: 7800000,
    },
    assets: [],
    liabilities: [],
  },
};

export const FIXTURE_PLAN: PlanOverviewData = {
  month: "2026-11",
  days_elapsed: 20,
  days_in_month: 30,
  budget_summary: {
    total_budgeted_minor: 3500000,
    total_spent_minor: 2480000,
    remaining_minor: 1020000,
    over_budget_count: 1,
  },
  budgets: [
    {
      id: 1,
      category_id: 1,
      category_name: "Food & Dining",
      color_token: "ember",
      monthly_limit_minor: 1200000,
      spent_minor: 980000,
      remaining_minor: 220000,
      projected_minor: 1470000,
      pct_used: 81.7,
      alert_threshold_pct: 80,
      status: "warning",
      notes: "",
    },
    {
      id: 2,
      category_id: 4,
      category_name: "Shopping",
      color_token: "iris",
      monthly_limit_minor: 1000000,
      spent_minor: 1120000,
      remaining_minor: -120000,
      projected_minor: 1680000,
      pct_used: 112.0,
      alert_threshold_pct: 80,
      status: "over",
      notes: "",
    },
    {
      id: 3,
      category_id: 5,
      category_name: "Travel & Commute",
      color_token: "cyan",
      monthly_limit_minor: 1300000,
      spent_minor: 380000,
      remaining_minor: 920000,
      projected_minor: 570000,
      pct_used: 29.2,
      alert_threshold_pct: 80,
      status: "ok",
      notes: "",
    },
  ],
  goals: [
    {
      id: 1,
      name: "12-Month Emergency Fund",
      icon: "shield",
      target_minor: 60000000,
      current_minor: 45000000,
      remaining_minor: 15000000,
      monthly_contribution_minor: 2500000,
      required_monthly_minor: 1875000,
      months_remaining: 8,
      target_date: "2027-07-31",
      linked_account_id: 3,
      linked_account_name: "SBI STDR FD",
      pct_complete: 75.0,
      status: "active",
      notes: "",
    },
    {
      id: 2,
      name: "House Down Payment",
      icon: "home",
      target_minor: 250000000,
      current_minor: 95000000,
      remaining_minor: 155000000,
      monthly_contribution_minor: 4500000,
      required_monthly_minor: 4305555,
      months_remaining: 36,
      target_date: "2029-11-30",
      linked_account_id: null,
      linked_account_name: null,
      pct_complete: 38.0,
      status: "active",
      notes: "",
    },
  ],
  fire_baseline: {
    current_net_worth_minor: 185400000,
    avg_monthly_inflow_minor: 9100000,
    avg_monthly_spend_minor: 3500000,
    avg_monthly_savings_minor: 5600000,
    annual_spend_minor: 42000000,
    fire_target_25x_minor: 1050000000,
  },
};
