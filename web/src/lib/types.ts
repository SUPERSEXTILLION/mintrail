export type AuthConfig = {
  app_name: string;
  auth_mode: "google_oauth" | "local";
  show_public_landing: boolean;
  needs_setup: boolean;
  google_configured: boolean;
};

export type UserProfile = {
  id: number;
  email: string;
  display_name: string;
  avatar_url: string | null;
  default_currency: string;
  fy_start_month: number;
  auto_purge_files: boolean;
  cash_withdrawal_as_expense: boolean;
};

export type AccountKind =
  | "savings"
  | "credit_card"
  | "cash_wallet"
  | "fd"
  | "rd"
  | "loan"
  | "mortgage"
  | "auto_loan"
  | "other_liability"
  | "stock"
  | "mutual_fund"
  | "crypto"
  | "property"
  | "vehicle"
  | "epf"
  | "gold"
  | "chit"
  | "other_asset";

export type AccountItem = {
  id: number;
  name: string;
  kind: AccountKind;
  institution: string;
  account_mask: string;
  currency: string;
  is_liability: boolean;
  current_balance_minor: number;
  converted_balance_minor?: number;
  base_currency?: string;
  balance_as_of: string | null;
  metadata: Record<string, unknown>;
  is_archived: boolean;
  pending_links: number;
};

export type AccountsSummary = {
  base_currency?: string;
  total_assets_minor: number;
  total_liabilities_minor: number;
  net_worth_minor: number;
  debt_to_asset_pct?: number;
  liquid_minor: number;
  fixed_income_minor: number;
  market_minor: number;
  crypto_minor?: number;
  property_vehicle_minor?: number;
  offline_retirement_minor: number;
  liabilities_minor: number;
};

export type CategoryItem = {
  id: number;
  parent_id: number | null;
  name: string;
  kind: "expense" | "income" | "transfer" | "investment";
  icon: string;
  color_token: string;
  is_system: boolean;
};

export type MerchantRuleItem = {
  id: number;
  match_field: "merchant_clean" | "raw_narration" | "upi_remark";
  match_type: "exact" | "contains" | "regex";
  pattern: string;
  category_id: number | null;
  txn_type_override: string | null;
  linked_asset_account_id: number | null;
  priority: number;
  created_from_review: boolean;
};

export type TransactionItem = {
  id: number;
  account_id: number;
  account_name: string;
  txn_date: string;
  txn_time: string | null;
  direction: "debit" | "credit";
  amount_minor: number;
  running_balance_minor: number | null;
  txn_type: "expense" | "income" | "transfer" | "investment_flow" | "refund" | "cash_withdrawal";
  raw_narration: string;
  merchant_clean: string;
  enrichment_title: string | null;
  upi_remark: string;
  payment_channel: string;
  utr_ref: string | null;
  category_id: number | null;
  category_name: string;
  category_color: string;
  categorized_by: string;
  confidence: number;
  needs_review: boolean;
  transfer_group_id: string | null;
  linked_asset_account_id: number | null;
  notes: string;
};

export type OverviewData = {
  range: { label: string; from: string; to: string; bucket: "day" | "week" | "month" };
  kpis: {
    net_worth_minor: number;
    total_assets_minor: number;
    total_liabilities_minor: number;
    inflow_minor: number;
    true_spend_minor: number;
    refunds_minor: number;
    net_savings_minor: number;
    savings_rate_pct: number;
    investments_minor: number;
    transfers_minor: number;
    cash_withdrawals_minor: number;
    prev: {
      inflow_minor: number;
      true_spend_minor: number;
      net_savings_minor: number;
      savings_rate_pct: number;
      investments_minor: number;
    };
  };
  trend: {
    bucket: string;
    inflow_minor: number;
    outflow_minor: number;
    net_minor: number;
    investment_minor: number;
  }[];
  categories: {
    category_id: number | null;
    name: string;
    color_token: string;
    amount_minor: number;
    count: number;
  }[];
  top_merchants: {
    merchant: string;
    amount_minor: number;
    count: number;
    category: string;
  }[];
  heatmap: { date: string; amount_minor: number }[];
  recurring_summary: {
    active_count: number;
    monthly_commitment_minor: number;
    upcoming: {
      id: number;
      merchant_clean: string;
      cadence: string;
      typical_amount_minor: number;
      next_expected_date: string | null;
      price_changed: boolean;
    }[];
  };
  meta: {
    needs_review_count: number;
    account_count: number;
    transaction_count: number;
  };
};

export type StatementImportItem = {
  id: number;
  account_id: number | null;
  source_role: "canonical_ledger" | "enrichment";
  provider: string;
  file_name: string;
  file_format: string;
  period_start: string | null;
  period_end: string | null;
  opening_balance_minor: number | null;
  closing_balance_minor: number | null;
  balance_verified: boolean;
  balance_delta_minor: number;
  status: string;
  stage: string;
  progress_pct: number;
  rows_inserted: number;
  rows_skipped_dedup: number;
  rows_flagged_review: number;
  token_usage: Record<string, { input_tokens: number; output_tokens: number }>;
  estimated_cost_usd: number;
  warnings: string[];
  error_message: string | null;
  created_at: string | null;
};

export type ReviewQueueData = {
  merchant_groups: {
    merchant_clean: string;
    count: number;
    total_amount_minor: number;
    sample_remarks: string[];
    sample_dates: string[];
    suggested_category_id: number | null;
    transaction_ids: number[];
  }[];
  suggested_asset_links: {
    transaction_id: number;
    txn_date: string;
    merchant_clean: string;
    raw_narration: string;
    amount_minor: number;
    direction: string;
    suggested_asset_account_id: number;
    suggested_asset_name: string;
  }[];
};

export type RecurringItem = {
  id: number;
  merchant_clean: string;
  category_id: number | null;
  category_name: string;
  direction: "debit" | "credit";
  cadence: string;
  typical_amount_minor: number;
  last_amount_minor: number;
  occurrence_count: number;
  last_seen_date: string;
  next_expected_date: string | null;
  price_changed: boolean;
  status: string;
};

export type LlmProviderId =
  | "auto"
  | "vertex_ai"
  | "google_genai"
  | "openai"
  | "anthropic"
  | "ollama"
  | "openai_compatible"
  | "none";

export type UserSettingsData = {
  default_currency: string;
  fy_start_month: number;
  auto_purge_files: boolean;
  cash_withdrawal_as_expense: boolean;
  models: {
    fast: string;
    vision: string;
    reconciler: string;
    advisor: string;
  };
  llm_provider: LlmProviderId;
  active_provider: LlmProviderId;
  ai_configured: boolean;
  llm_base_url: string;
  providers: Record<string, boolean>;
  provider_presets: Record<
    string,
    { fast: string; vision: string; reconciler: string; advisor: string }
  >;
  vertex_configured: boolean;
  gcp_project_id: string;
  vertex_location: string;
};

export type AiCostsData = {
  total_estimated_cost_usd: number;
  import_count: number;
  chat_count?: number;
  chat_cost_usd?: number;
  by_model: Record<string, { input_tokens: number; output_tokens: number }>;
  recent: {
    id: number;
    file_name: string;
    rows_inserted: number;
    estimated_cost_usd: number;
    created_at: string | null;
  }[];
};

export type FxRateItem = {
  currency: string;
  rate_per_usd: string;
  rate_to_base: string;
  source: string;
  updated_at: string | null;
};

export type FxRatesData = {
  base_currency: string;
  supported_currencies: string[];
  rates: FxRateItem[];
};

export type RulePreviewResult = {
  matched_count: number;
  sample_merchants: string[];
};

export type SankeyData = {
  inflows: { name: string; amount_minor: number }[];
  total_inflow_minor: number;
  total_spend_minor: number;
  investments_minor: number;
  surplus_minor: number;
  net_savings_minor: number;
  categories: { name: string; color_token: string; amount_minor: number; count: number }[];
  sub_items: { parent: string; name: string; amount_minor: number; color_token: string }[];
};

export type MoneyInOutPoint = {
  month: string;
  inflow_minor: number;
  outflow_minor: number;
  investment_minor: number;
  net_minor: number;
  savings_rate_pct: number;
};

export type NetWorthPoint = {
  month: string;
  assets_minor: number;
  liabilities_minor: number;
  net_worth_minor: number;
};

export type ReportsSummaryData = {
  range: { label: string; from: string; to: string };
  sankey: SankeyData;
  money_in_out: MoneyInOutPoint[];
  net_worth: {
    current_minor: number;
    change_minor: number;
    change_pct: number;
    series: NetWorthPoint[];
  };
  income_statement: {
    inflow_minor: number;
    true_spend_minor: number;
    refunds_minor: number;
    investments_minor: number;
    net_savings_minor: number;
    savings_rate_pct: number;
    income_rows: { name: string; amount_minor: number }[];
    expense_rows: { name: string; color_token: string; amount_minor: number; count: number }[];
  };
  balance_sheet: {
    summary: AccountsSummary;
    assets: AccountItem[];
    liabilities: AccountItem[];
  };
};

export type BudgetItem = {
  id: number;
  category_id: number;
  category_name: string;
  color_token: string;
  monthly_limit_minor: number;
  spent_minor: number;
  remaining_minor: number;
  projected_minor: number;
  pct_used: number;
  alert_threshold_pct: number;
  status: "ok" | "warning" | "over";
  notes: string;
};

export type FinancialGoalItem = {
  id: number;
  name: string;
  icon: string;
  target_minor: number;
  current_minor: number;
  remaining_minor: number;
  monthly_contribution_minor: number;
  required_monthly_minor: number | null;
  months_remaining: number | null;
  target_date: string | null;
  linked_account_id: number | null;
  linked_account_name: string | null;
  pct_complete: number;
  status: string;
  notes: string;
};

export type PlanOverviewData = {
  month: string;
  days_elapsed: number;
  days_in_month: number;
  budget_summary: {
    total_budgeted_minor: number;
    total_spent_minor: number;
    remaining_minor: number;
    over_budget_count: number;
  };
  budgets: BudgetItem[];
  goals: FinancialGoalItem[];
  fire_baseline: {
    current_net_worth_minor: number;
    avg_monthly_inflow_minor: number;
    avg_monthly_spend_minor: number;
    avg_monthly_savings_minor: number;
    annual_spend_minor: number;
    fire_target_25x_minor: number;
  };
};
