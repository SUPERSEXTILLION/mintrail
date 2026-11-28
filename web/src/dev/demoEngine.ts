import type {
  AccountItem,
  AccountKind,
  AccountsSummary,
  AiCostsData,
  BudgetItem,
  CategoryItem,
  FinancialGoalItem,
  FxRatesData,
  MerchantRuleItem,
  OverviewData,
  PlanOverviewData,
  RecurringItem,
  ReportsSummaryData,
  ReviewQueueData,
  RulePreviewResult,
  StatementImportItem,
  TransactionItem,
  UserProfile,
  UserSettingsData,
} from "../lib/types";
import {
  FIXTURE_ACCOUNTS,
  FIXTURE_AI_COSTS,
  FIXTURE_FX_RATES,
  FIXTURE_IMPORTS,
  FIXTURE_REVIEW_QUEUE,
  FIXTURE_RULES,
  FIXTURE_SETTINGS,
  FIXTURE_USER,
} from "./fixtures";

// Deterministic PRNG (mulberry32) so every visitor gets consistent, realistic 18-month numbers
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  return next;
}

function daysBetween(startStr: string, endStr: string): number {
  const a = parseIso(startStr);
  const b = parseIso(endStr);
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1);
}

function ymKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function bucketKey(dateStr: string, bucket: "day" | "week" | "month"): string {
  if (bucket === "day") return dateStr;
  if (bucket === "month") return `${dateStr.slice(0, 7)}-01`;
  const d = parseIso(dateStr);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  return isoDate(addDays(d, -dow));
}

function monthKeysBetween(startStr: string, endStr: string): string[] {
  const s = parseIso(startStr);
  const e = parseIso(endStr);
  const keys: string[] = [];
  let y = s.getFullYear();
  let m = s.getMonth();
  const endY = e.getFullYear();
  const endM = e.getMonth();
  while (y < endY || (y === endY && m <= endM)) {
    keys.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return keys;
}

const DEMO_CATEGORIES_SEED: CategoryItem[] = [
  { id: 1, parent_id: null, name: "Food & Dining", kind: "expense", icon: "utensils", color_token: "ember", is_system: true },
  { id: 2, parent_id: null, name: "Groceries", kind: "expense", icon: "shopping-cart", color_token: "mint", is_system: true },
  { id: 3, parent_id: null, name: "Housing & Utilities", kind: "expense", icon: "home", color_token: "crit", is_system: true },
  { id: 4, parent_id: null, name: "Shopping & Apparel", kind: "expense", icon: "bag", color_token: "violet", is_system: true },
  { id: 5, parent_id: null, name: "Transport & Fuel", kind: "expense", icon: "car", color_token: "iris", is_system: true },
  { id: 6, parent_id: null, name: "Subscriptions & Software", kind: "expense", icon: "repeat", color_token: "iris", is_system: true },
  { id: 7, parent_id: null, name: "Healthcare & Pharmacy", kind: "expense", icon: "heart", color_token: "med", is_system: true },
  { id: 8, parent_id: null, name: "Salary & Payroll", kind: "income", icon: "wallet", color_token: "mint", is_system: true },
  { id: 9, parent_id: null, name: "Investments & Savings", kind: "investment", icon: "pie-chart", color_token: "violet", is_system: true },
  { id: 10, parent_id: null, name: "Self Transfer", kind: "transfer", icon: "arrow-left-right", color_token: "iris", is_system: true },
  { id: 11, parent_id: null, name: "Travel & Vacations", kind: "expense", icon: "plane", color_token: "info", is_system: true },
  { id: 12, parent_id: null, name: "Loan EMI", kind: "expense", icon: "landmark", color_token: "ember", is_system: true },
  { id: 13, parent_id: null, name: "Freelance Consulting", kind: "income", icon: "briefcase", color_token: "lime", is_system: true },
  { id: 14, parent_id: null, name: "Dividends & Cashback", kind: "income", icon: "sparkles", color_token: "signal", is_system: true },
];

const FX_USD_RATES: Record<string, number> = {
  USD: 1.0,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  AED: 3.6725,
  SGD: 1.34,
  CAD: 1.39,
  AUD: 1.53,
  JPY: 154.0,
  CHF: 0.88,
};

function convertMinor(amountMinor: number, fromCur: string, toCur: string, rates: Record<string, number>): number {
  const src = (fromCur || "INR").toUpperCase();
  const dst = (toCur || "INR").toUpperCase();
  if (src === dst || amountMinor === 0) return amountMinor;
  const rs = rates[src];
  const rd = rates[dst];
  if (!rs || !rd) return amountMinor;
  return Math.round((amountMinor * rd) / rs);
}

function generate18MonthsTransactions(
  today: Date,
  accounts: AccountItem[],
  categories: CategoryItem[],
): TransactionItem[] {
  const rng = makeRng(20261129);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const acctById = new Map(accounts.map((a) => [a.id, a]));
  const todayStr = isoDate(today);
  const rows: TransactionItem[] = [];
  let idSeq = 1001;

  const pushTxn = (opts: {
    date: string;
    time?: string;
    accountId: number;
    direction: "debit" | "credit";
    amountMinor: number;
    txnType: TransactionItem["txn_type"];
    merchant: string;
    enrichment?: string | null;
    remark?: string;
    channel?: string;
    catId: number | null;
    transferGroup?: string | null;
    linkedAssetId?: number | null;
    needsReview?: boolean;
    notes?: string;
  }) => {
    if (opts.date > todayStr) return;
    const cat = opts.catId ? catById.get(opts.catId) : undefined;
    const acct = acctById.get(opts.accountId);
    const channel = opts.channel || "upi";
    const utr = channel === "upi" ? String(600000000000 + idSeq * 7919).slice(0, 12) : null;
    rows.push({
      id: idSeq++,
      account_id: opts.accountId,
      account_name: acct?.name || "Kotak 811 Savings",
      txn_date: opts.date,
      txn_time: opts.time || null,
      direction: opts.direction,
      amount_minor: Math.max(100, Math.round(opts.amountMinor)),
      running_balance_minor: null,
      txn_type: opts.txnType,
      raw_narration:
        channel === "upi"
          ? `UPI/${opts.merchant.toUpperCase()}/${utr}/${opts.remark || "PayviaUPI"}`
          : `${channel.toUpperCase()}/${opts.merchant.toUpperCase()}`,
      merchant_clean: opts.merchant,
      enrichment_title: opts.enrichment ?? null,
      upi_remark: opts.remark || "",
      payment_channel: channel,
      utr_ref: utr,
      category_id: opts.catId,
      category_name: cat?.name || "Uncategorized",
      category_color: cat?.color_token || "med",
      categorized_by: opts.needsReview ? "ai" : "rule",
      confidence: opts.needsReview ? 0.54 : 0.98,
      needs_review: Boolean(opts.needsReview),
      transfer_group_id: opts.transferGroup ?? null,
      linked_asset_account_id: opts.linkedAssetId ?? null,
      notes: opts.notes || "",
    });
  };

  const foodMerchants = [
    ["Swiggy Food", "Swiggy Instamart & Food", "dinner"],
    ["Zomato Dining", "Zomato Gold", "lunch"],
    ["Third Wave Coffee", null, "coffee"],
    ["Corner House Ice Cream", null, "dessert"],
    ["Truffles Cafe", null, "weekend dining"],
  ] as const;

  const groceryMerchants = [
    ["Blinkit", "Blinkit Groceries", "groceries"],
    ["Zepto", "Zepto Fresh", "veggies"],
    ["BigBasket", null, "monthly pantry"],
    ["Local Dairy Vendor", null, "milk & curd"],
  ] as const;

  const transportMerchants = [
    ["BP Petrol Pump", null, "petrol"],
    ["Uber India", null, "cab ride"],
    ["Namma Metro", null, "metro pass"],
  ] as const;

  const shoppingMerchants = [
    ["Amazon India", "Amazon Pay", "home essentials"],
    ["Myntra", null, "apparel"],
    ["Decathlon Sports", null, "running gear"],
    ["Lenskart", null, "eyewear"],
  ] as const;

  // Generate 18 months ending with current month
  for (let offset = 17; offset >= 0; offset -= 1) {
    const mDate = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    const y = mDate.getFullYear();
    const m = mDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const dStr = (day: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(Math.min(day, daysInMonth)).padStart(2, "0")}`;

    // Salary (annual increment 10 months ago)
    const salaryMinor = offset < 10 ? 12_850_000 : 11_450_000;
    pushTxn({
      date: dStr(1),
      time: "09:15",
      accountId: 1,
      direction: "credit",
      amountMinor: salaryMinor,
      txnType: "income",
      merchant: "Monthly Payroll",
      channel: "neft",
      catId: 8,
      notes: `${ymKey(mDate)} salary credit`,
    });

    // Quarterly freelance consulting + occasional dividend/cashback
    if (offset % 3 === 1) {
      pushTxn({
        date: dStr(14),
        time: "16:40",
        accountId: 2,
        direction: "credit",
        amountMinor: 3_600_000 + Math.round(rng() * 1_400_000),
        txnType: "income",
        merchant: "Advisory Consulting",
        channel: "neft",
        catId: 13,
      });
    }
    if (offset % 2 === 0) {
      pushTxn({
        date: dStr(22),
        time: "11:05",
        accountId: 1,
        direction: "credit",
        amountMinor: 185_000 + Math.round(rng() * 140_000),
        txnType: "income",
        merchant: "CRED Cashback & Dividends",
        channel: "neft",
        catId: 14,
      });
    }

    // Fixed Monthly Bills & Rent
    pushTxn({
      date: dStr(2),
      time: "08:00",
      accountId: 1,
      direction: "debit",
      amountMinor: 2_400_000,
      txnType: "expense",
      merchant: "Apartment Rent",
      remark: "monthly rent",
      catId: 3,
    });
    pushTxn({
      date: dStr(2),
      time: "10:12",
      accountId: 5,
      direction: "debit",
      amountMinor: offset < 3 ? 214_700 : 185_000,
      txnType: "expense",
      merchant: "Claude AI Subscription",
      channel: "card",
      catId: 6,
    });
    pushTxn({
      date: dStr(5),
      time: "07:30",
      accountId: 2,
      direction: "debit",
      amountMinor: 677_600,
      txnType: "expense",
      merchant: "Course EMI (Aditya Birla)",
      channel: "nach",
      catId: 12,
      linkedAssetId: 12,
    });
    pushTxn({
      date: dStr(7),
      time: "10:00",
      accountId: 2,
      direction: "debit",
      amountMinor: 172_500,
      txnType: "expense",
      merchant: "LIC Insurance Premium",
      channel: "nach",
      catId: 7,
    });
    pushTxn({
      date: dStr(9),
      time: "18:20",
      accountId: 1,
      direction: "debit",
      amountMinor: 245_000 + Math.round(rng() * 95_000),
      txnType: "expense",
      merchant: "BESCOM Power & ACT Fiber",
      remark: "electricity & broadband",
      catId: 3,
    });
    pushTxn({
      date: dStr(20),
      time: "12:15",
      accountId: 1,
      direction: "debit",
      amountMinor: 58_500 + Math.round(rng() * 18_000),
      txnType: "expense",
      merchant: "Bangalore Water (BWSSB)",
      remark: "water bill",
      catId: 3,
    });

    // Investments (excluded from true spend, tracked as wealth allocations)
    pushTxn({
      date: dStr(10),
      time: "09:45",
      accountId: 1,
      direction: "debit",
      amountMinor: 1_500_000,
      txnType: "investment_flow",
      merchant: "Groww Nifty 50 SIP",
      remark: "monthly sip",
      catId: 9,
      linkedAssetId: 8,
    });
    pushTxn({
      date: dStr(15),
      time: "08:30",
      accountId: 2,
      direction: "debit",
      amountMinor: 1_000_000,
      txnType: "investment_flow",
      merchant: "SBI Monthly RD",
      channel: "auto_debit",
      catId: 9,
      linkedAssetId: 7,
    });
    pushTxn({
      date: dStr(16),
      time: "14:00",
      accountId: 1,
      direction: "debit",
      amountMinor: 600_000,
      txnType: "investment_flow",
      merchant: "Family Chit Installment",
      remark: "chit monthly",
      catId: 9,
      linkedAssetId: 11,
    });

    // Paired Self-Transfer (Kotak -> SBI) demonstrating zero double-counting
    const trfId = `trf-demo-${y}-${m + 1}`;
    pushTxn({
      date: dStr(18),
      time: "11:20",
      accountId: 1,
      direction: "debit",
      amountMinor: 2_000_000,
      txnType: "transfer",
      merchant: "Self Transfer to SBI",
      remark: "savings sweep",
      catId: 10,
      transferGroup: trfId,
    });
    pushTxn({
      date: dStr(18),
      time: "11:20",
      accountId: 2,
      direction: "credit",
      amountMinor: 2_000_000,
      txnType: "transfer",
      merchant: "Self Transfer from Kotak",
      remark: "savings sweep",
      catId: 10,
      transferGroup: trfId,
    });

    // Everyday Food & Dining (6-8 entries/mo spread across the month)
    for (let i = 0; i < 7; i += 1) {
      const day = Math.min(daysInMonth, 2 + i * 4 + Math.floor(rng() * 2));
      const [merch, enrich, rem] = foodMerchants[Math.floor(rng() * foodMerchants.length)];
      pushTxn({
        date: dStr(day),
        time: `${12 + Math.floor(rng() * 10)}:${String(Math.floor(rng() * 59)).padStart(2, "0")}`,
        accountId: i % 3 === 0 ? 5 : 1,
        direction: "debit",
        amountMinor: 32_000 + Math.round(rng() * 115_000),
        txnType: "expense",
        merchant: merch,
        enrichment: enrich,
        remark: rem,
        catId: 1,
      });
    }

    // Groceries (5 entries/mo)
    for (let i = 0; i < 5; i += 1) {
      const day = Math.min(daysInMonth, 3 + i * 5 + Math.floor(rng() * 2));
      const [merch, enrich, rem] = groceryMerchants[Math.floor(rng() * groceryMerchants.length)];
      pushTxn({
        date: dStr(day),
        time: `${8 + Math.floor(rng() * 12)}:${String(Math.floor(rng() * 59)).padStart(2, "0")}`,
        accountId: 1,
        direction: "debit",
        amountMinor: 42_000 + Math.round(rng() * 125_000),
        txnType: "expense",
        merchant: merch,
        enrichment: enrich,
        remark: rem,
        catId: merch === "Local Dairy Vendor" && offset === 0 && i === 0 ? null : 2,
        needsReview: merch === "Local Dairy Vendor" && offset === 0 && i === 0,
      });
    }

    // Transport & Fuel (3 entries/mo)
    for (let i = 0; i < 3; i += 1) {
      const day = Math.min(daysInMonth, 4 + i * 9);
      const [merch, enrich, rem] = transportMerchants[i % transportMerchants.length];
      pushTxn({
        date: dStr(day),
        time: "09:40",
        accountId: 1,
        direction: "debit",
        amountMinor: 48_000 + Math.round(rng() * 145_000),
        txnType: "expense",
        merchant: merch,
        enrichment: enrich,
        remark: rem,
        catId: 5,
      });
    }

    // Shopping & Apparel (2 entries/mo, seasonal boost in Oct/Nov)
    const seasonalBoost = m === 9 || m === 10 ? 1.8 : 1.0;
    for (let i = 0; i < 2; i += 1) {
      const day = Math.min(daysInMonth, 8 + i * 13);
      const [merch, enrich, rem] = shoppingMerchants[Math.floor(rng() * shoppingMerchants.length)];
      pushTxn({
        date: dStr(day),
        time: "20:15",
        accountId: 5,
        direction: "debit",
        amountMinor: Math.round((125_000 + rng() * 340_000) * seasonalBoost),
        txnType: "expense",
        merchant: merch,
        enrichment: enrich,
        remark: rem,
        channel: "card",
        catId: 4,
      });
    }

    // Healthcare / Pharmacy (every other month)
    if (offset % 2 === 1) {
      pushTxn({
        date: dStr(19),
        time: "17:10",
        accountId: 1,
        direction: "debit",
        amountMinor: 65_000 + Math.round(rng() * 145_000),
        txnType: "expense",
        merchant: "Apollo Pharmacy",
        remark: "medicines",
        catId: 7,
      });
    }

    // Travel & Vacations (every 4 months)
    if (offset % 4 === 2) {
      pushTxn({
        date: dStr(24),
        time: "15:30",
        accountId: 5,
        direction: "debit",
        amountMinor: 1_450_000 + Math.round(rng() * 980_000),
        txnType: "expense",
        merchant: offset % 8 === 2 ? "IndiGo Airlines" : "Airbnb Coorg Stay",
        channel: "card",
        catId: 11,
      });
    }

    // Occasional Refund (netted against gross spend)
    if (offset % 3 === 0) {
      pushTxn({
        date: dStr(25),
        time: "14:22",
        accountId: 5,
        direction: "credit",
        amountMinor: 85_000 + Math.round(rng() * 95_000),
        txnType: "refund",
        merchant: "Amazon Refund",
        channel: "card",
        catId: 4,
      });
    }

    // Occasional ATM Cash Withdrawal
    if (offset % 2 === 0) {
      pushTxn({
        date: dStr(12),
        time: "16:05",
        accountId: 1,
        direction: "debit",
        amountMinor: 400_000,
        txnType: "cash_withdrawal",
        merchant: "HDFC ATM Cash",
        channel: "atm",
        catId: 10,
      });
    }

    // Multi-currency USD account entry ($29/mo cloud dev server on USD account #13)
    pushTxn({
      date: dStr(11),
      time: "19:00",
      accountId: 13,
      direction: "debit",
      amountMinor: 2_900, // $29.00 -> converts to ~₹2,450.50 in INR base
      txnType: "expense",
      merchant: "Cloud VPS Hosting (USD)",
      channel: "card",
      catId: 6,
    });
  }

  // Ensure the last 7 days always have fresh activity for 7d / 14d presets
  const recentOffsets = [
    { delta: 0, merch: "Swiggy Food", enrich: "Swiggy Dineout", amt: 68_500, catId: 1, acct: 1 },
    { delta: -1, merch: "Blinkit", enrich: "Blinkit Groceries", amt: 94_000, catId: 2, acct: 1 },
    { delta: -2, merch: "BP Petrol Pump", enrich: null, amt: 155_000, catId: 5, acct: 1 },
    { delta: -3, merch: "Amazon India", enrich: "Amazon Pay", amt: 245_000, catId: 4, acct: 5 },
    { delta: -5, merch: "Third Wave Coffee", enrich: null, amt: 42_000, catId: 1, acct: 1 },
    { delta: -6, merch: "Local Dairy Vendor", enrich: null, amt: 28_000, catId: null, acct: 1, review: true },
  ];
  for (const r of recentOffsets) {
    pushTxn({
      date: isoDate(addDays(today, r.delta)),
      time: "18:30",
      accountId: r.acct,
      direction: "debit",
      amountMinor: r.amt,
      txnType: "expense",
      merchant: r.merch,
      enrichment: r.enrich,
      catId: r.catId,
      needsReview: Boolean(r.review),
    });
  }

  // Sort newest first
  rows.sort((a, b) => (b.txn_date === a.txn_date ? b.id - a.id : b.txn_date.localeCompare(a.txn_date)));
  return rows;
}

class DemoVaultEngine {
  today: Date;
  user: UserProfile;
  settings: UserSettingsData;
  fxRates: Record<string, number>;
  fxSource: Record<string, string>;
  accounts: AccountItem[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
  rules: MerchantRuleItem[];
  imports: StatementImportItem[];
  aiCosts: AiCostsData;
  reviewQueue: ReviewQueueData;
  budgets: { id: number; category_id: number; monthly_limit_minor: number; alert_threshold_pct: number; notes: string }[];
  goals: {
    id: number;
    name: string;
    icon: string;
    target_minor: number;
    current_minor: number;
    monthly_contribution_minor: number;
    target_date: string | null;
    linked_account_id: number | null;
    status: string;
    notes: string;
  }[];

  constructor() {
    this.today = new Date();
    this.user = { ...FIXTURE_USER };
    this.settings = { ...FIXTURE_SETTINGS, models: { ...FIXTURE_SETTINGS.models } };
    this.fxRates = { ...FX_USD_RATES };
    this.fxSource = Object.fromEntries(Object.keys(FX_USD_RATES).map((k) => [k, "default"]));
    this.accounts = FIXTURE_ACCOUNTS.items.map((a) => ({ ...a, metadata: { ...a.metadata } }));
    this.categories = DEMO_CATEGORIES_SEED.map((c) => ({ ...c }));
    this.transactions = generate18MonthsTransactions(this.today, this.accounts, this.categories);
    this.rules = FIXTURE_RULES.map((r) => ({ ...r }));
    this.imports = FIXTURE_IMPORTS.map((i) => ({ ...i }));
    this.aiCosts = { ...FIXTURE_AI_COSTS };
    this.reviewQueue = {
      merchant_groups: FIXTURE_REVIEW_QUEUE.merchant_groups.map((g) => ({ ...g })),
      suggested_asset_links: FIXTURE_REVIEW_QUEUE.suggested_asset_links.map((l) => ({ ...l })),
    };
    this.budgets = [
      { id: 1, category_id: 1, monthly_limit_minor: 1_200_000, alert_threshold_pct: 80, notes: "Dining & coffee" },
      { id: 2, category_id: 2, monthly_limit_minor: 800_000, alert_threshold_pct: 80, notes: "Weekly groceries" },
      { id: 3, category_id: 4, monthly_limit_minor: 1_000_000, alert_threshold_pct: 80, notes: "Discretionary shopping" },
      { id: 4, category_id: 5, monthly_limit_minor: 600_000, alert_threshold_pct: 80, notes: "Fuel & cabs" },
    ];
    this.goals = [
      {
        id: 1,
        name: "12-Month Emergency Fund",
        icon: "shield",
        target_minor: 60_000_000,
        current_minor: 39_000_000,
        monthly_contribution_minor: 2_500_000,
        target_date: isoDate(addDays(this.today, 270)),
        linked_account_id: 6,
        status: "active",
        notes: "Linked to SBI Term Deposit STDR",
      },
      {
        id: 2,
        name: "House Down Payment",
        icon: "home",
        target_minor: 250_000_000,
        current_minor: 95_000_000,
        monthly_contribution_minor: 4_500_000,
        target_date: isoDate(addDays(this.today, 1080)),
        linked_account_id: null,
        status: "active",
        notes: "",
      },
    ];
  }

  private baseCurrency(): string {
    return (this.user.default_currency || "INR").toUpperCase();
  }

  private txnAmountInBase(t: TransactionItem): number {
    const acct = this.accounts.find((a) => a.id === t.account_id);
    const cur = acct?.currency || this.baseCurrency();
    return convertMinor(t.amount_minor, cur, this.baseCurrency(), this.fxRates);
  }

  getAccountsPayload(): { items: AccountItem[]; summary: AccountsSummary } {
    const base = this.baseCurrency();
    let totalAssets = 0;
    let totalLiabilities = 0;
    let liquid = 0;
    let fixedIncome = 0;
    let market = 0;
    let crypto = 0;
    let propVeh = 0;
    let offlineRet = 0;

    const items = this.accounts
      .filter((a) => !a.is_archived)
      .map((a) => {
        const conv = convertMinor(a.current_balance_minor, a.currency, base, this.fxRates);
        if (a.is_liability) {
          totalLiabilities += conv;
        } else {
          totalAssets += conv;
          if (a.kind === "savings" || a.kind === "cash_wallet") liquid += conv;
          else if (a.kind === "fd" || a.kind === "rd") fixedIncome += conv;
          else if (a.kind === "stock" || a.kind === "mutual_fund") market += conv;
          else if (a.kind === "crypto") crypto += conv;
          else if (a.kind === "property" || a.kind === "vehicle") propVeh += conv;
          else offlineRet += conv;
        }
        return { ...a, converted_balance_minor: conv, base_currency: base };
      });

    const debtToAsset = totalAssets > 0 ? Number(((totalLiabilities / totalAssets) * 100).toFixed(1)) : 0;
    return {
      items,
      summary: {
        base_currency: base,
        total_assets_minor: totalAssets,
        total_liabilities_minor: totalLiabilities,
        net_worth_minor: totalAssets - totalLiabilities,
        debt_to_asset_pct: debtToAsset,
        liquid_minor: liquid,
        fixed_income_minor: fixedIncome,
        market_minor: market,
        crypto_minor: crypto,
        property_vehicle_minor: propVeh,
        offline_retirement_minor: offlineRet,
        liabilities_minor: totalLiabilities,
      },
    };
  }

  resolveRange(params: URLSearchParams, defaultPreset = "1M"): {
    startStr: string;
    endStr: string;
    label: string;
    bucket: "day" | "week" | "month";
  } {
    const fromParam = params.get("from");
    const toParam = params.get("to");
    const now = this.today;
    let startStr: string;
    let endStr: string;
    let label: string;

    if (fromParam && toParam) {
      startStr = fromParam <= toParam ? fromParam : toParam;
      endStr = fromParam <= toParam ? toParam : fromParam;
      label = "custom";
    } else {
      const key = (params.get("range") || defaultPreset).trim().toUpperCase();
      endStr = isoDate(now);
      if (key === "7D") {
        startStr = isoDate(addDays(now, -6));
        label = "7d";
      } else if (key === "14D") {
        startStr = isoDate(addDays(now, -13));
        label = "14d";
      } else if (key === "1M") {
        startStr = isoDate(addDays(now, -29));
        label = "1M";
      } else if (key === "3M") {
        startStr = isoDate(addDays(now, -89));
        label = "3M";
      } else if (key === "6M") {
        startStr = isoDate(addDays(now, -179));
        label = "6M";
      } else if (key === "1Y") {
        startStr = isoDate(addDays(now, -364));
        label = "1Y";
      } else if (key === "FY") {
        const fyMonth = this.user.fy_start_month || 4;
        const fyYear = now.getMonth() + 1 >= fyMonth ? now.getFullYear() : now.getFullYear() - 1;
        startStr = isoDate(new Date(fyYear, fyMonth - 1, 1));
        label = "FY";
      } else if (key === "ALL") {
        const minDate = this.transactions.reduce(
          (min, t) => (t.txn_date < min ? t.txn_date : min),
          isoDate(addDays(now, -364)),
        );
        startStr = minDate;
        label = "All";
      } else {
        startStr = isoDate(addDays(now, -29));
        label = "1M";
      }
    }

    const span = daysBetween(startStr, endStr);
    const bucket: "day" | "week" | "month" = span <= 45 ? "day" : span <= 185 ? "week" : "month";
    return { startStr, endStr, label, bucket };
  }

  private computeKpis(txns: TransactionItem[]) {
    const includeCash = Boolean(this.user.cash_withdrawal_as_expense);
    let inflow = 0;
    let grossSpend = 0;
    let refunds = 0;
    let investments = 0;
    let transfers = 0;
    let cashWithdrawals = 0;

    for (const t of txns) {
      const amt = this.txnAmountInBase(t);
      if (t.txn_type === "transfer" && t.transfer_group_id) {
        transfers += amt;
      } else if (t.txn_type === "income" || (t.direction === "credit" && t.txn_type !== "refund" && t.txn_type !== "investment_flow")) {
        inflow += amt;
      } else if (t.txn_type === "expense") {
        grossSpend += amt;
      } else if (t.txn_type === "refund") {
        refunds += amt;
      } else if (t.txn_type === "investment_flow") {
        investments += amt;
      } else if (t.txn_type === "transfer") {
        transfers += amt;
      } else if (t.txn_type === "cash_withdrawal") {
        cashWithdrawals += amt;
        if (includeCash) grossSpend += amt;
      }
    }
    const trueSpend = Math.max(0, grossSpend - refunds);
    const netSavings = inflow - trueSpend;
    const savingsRate = inflow > 0 ? Number(((netSavings / inflow) * 100).toFixed(1)) : 0;
    return {
      inflow_minor: inflow,
      true_spend_minor: trueSpend,
      refunds_minor: refunds,
      net_savings_minor: netSavings,
      savings_rate_pct: savingsRate,
      investments_minor: investments,
      transfers_minor: transfers,
      cash_withdrawals_minor: cashWithdrawals,
    };
  }

  getRecurringPayload(): { monthly_commitment_minor: number; items: RecurringItem[] } {
    const y = this.today.getFullYear();
    const m = this.today.getMonth();
    const curDate = (day: number) => {
      const maxD = new Date(y, m + 1, 0).getDate();
      return isoDate(new Date(y, m, Math.min(day, maxD)));
    };
    const prevDate = (day: number) => {
      const maxD = new Date(y, m, 0).getDate();
      return isoDate(new Date(y, m - 1, Math.min(day, maxD)));
    };
    const items: RecurringItem[] = [
      { id: 1, merchant_clean: "Monthly Payroll", category_id: 8, category_name: "Salary & Payroll", direction: "credit", cadence: "monthly", typical_amount_minor: 12_850_000, last_amount_minor: 12_850_000, occurrence_count: 18, last_seen_date: prevDate(1), next_expected_date: curDate(1), price_changed: false, status: "active" },
      { id: 2, merchant_clean: "Apartment Rent", category_id: 3, category_name: "Housing & Utilities", direction: "debit", cadence: "monthly", typical_amount_minor: 2_400_000, last_amount_minor: 2_400_000, occurrence_count: 18, last_seen_date: prevDate(2), next_expected_date: curDate(2), price_changed: false, status: "active" },
      { id: 3, merchant_clean: "Groww Nifty 50 SIP", category_id: 9, category_name: "Investments & Savings", direction: "debit", cadence: "monthly", typical_amount_minor: 1_500_000, last_amount_minor: 1_500_000, occurrence_count: 18, last_seen_date: prevDate(10), next_expected_date: curDate(10), price_changed: false, status: "active" },
      { id: 4, merchant_clean: "SBI Monthly RD", category_id: 9, category_name: "Investments & Savings", direction: "debit", cadence: "monthly", typical_amount_minor: 1_000_000, last_amount_minor: 1_000_000, occurrence_count: 18, last_seen_date: prevDate(15), next_expected_date: curDate(15), price_changed: false, status: "active" },
      { id: 5, merchant_clean: "Course EMI (Aditya Birla)", category_id: 12, category_name: "Loan EMI", direction: "debit", cadence: "monthly", typical_amount_minor: 677_600, last_amount_minor: 677_600, occurrence_count: 18, last_seen_date: prevDate(5), next_expected_date: curDate(5), price_changed: false, status: "active" },
      { id: 6, merchant_clean: "BESCOM Power & ACT Fiber", category_id: 3, category_name: "Housing & Utilities", direction: "debit", cadence: "monthly", typical_amount_minor: 290_000, last_amount_minor: 312_000, occurrence_count: 18, last_seen_date: prevDate(9), next_expected_date: curDate(9), price_changed: false, status: "active" },
      { id: 7, merchant_clean: "Claude AI Subscription", category_id: 6, category_name: "Subscriptions & Software", direction: "debit", cadence: "monthly", typical_amount_minor: 185_000, last_amount_minor: 214_700, occurrence_count: 12, last_seen_date: prevDate(2), next_expected_date: curDate(2), price_changed: true, status: "active" },
      { id: 8, merchant_clean: "LIC Insurance Premium", category_id: 7, category_name: "Healthcare & Pharmacy", direction: "debit", cadence: "monthly", typical_amount_minor: 172_500, last_amount_minor: 172_500, occurrence_count: 18, last_seen_date: prevDate(7), next_expected_date: curDate(7), price_changed: false, status: "active" },
      { id: 9, merchant_clean: "Bangalore Water (BWSSB)", category_id: 3, category_name: "Housing & Utilities", direction: "debit", cadence: "monthly", typical_amount_minor: 66_000, last_amount_minor: 68_500, occurrence_count: 18, last_seen_date: prevDate(20), next_expected_date: curDate(20), price_changed: false, status: "active" },
    ];
    const monthlyCommitment = items
      .filter((r) => r.direction === "debit")
      .reduce((acc, r) => acc + r.typical_amount_minor, 0);
    return { monthly_commitment_minor: monthlyCommitment, items };
  }

  getOverview(params: URLSearchParams): OverviewData {
    const { startStr, endStr, label, bucket } = this.resolveRange(params, "1M");
    const span = daysBetween(startStr, endStr);
    const prevEnd = isoDate(addDays(parseIso(startStr), -1));
    const prevStart = isoDate(addDays(parseIso(prevEnd), -(span - 1)));

    const currTxns = this.transactions.filter((t) => t.txn_date >= startStr && t.txn_date <= endStr);
    const prevTxns = this.transactions.filter((t) => t.txn_date >= prevStart && t.txn_date <= prevEnd);

    const currKpis = this.computeKpis(currTxns);
    const prevKpis = this.computeKpis(prevTxns);
    const acctSummary = this.getAccountsPayload().summary;
    const includeCash = Boolean(this.user.cash_withdrawal_as_expense);

    const trendMap = new Map<string, { inflow_minor: number; outflow_minor: number; investment_minor: number }>();
    const catTotals = new Map<
      number | null,
      { category_id: number | null; name: string; color_token: string; amount_minor: number; count: number }
    >();
    const merchantTotals = new Map<
      string,
      { merchant: string; amount_minor: number; count: number; category: string }
    >();
    const heatmapMap = new Map<string, number>();

    for (const t of currTxns) {
      if (t.txn_type === "transfer" && t.transfer_group_id) continue;
      const amt = this.txnAmountInBase(t);
      const b = bucketKey(t.txn_date, bucket);
      const tEntry = trendMap.get(b) || { inflow_minor: 0, outflow_minor: 0, investment_minor: 0 };
      if (t.txn_type === "income" || (t.direction === "credit" && t.txn_type !== "refund" && t.txn_type !== "investment_flow")) {
        tEntry.inflow_minor += amt;
      } else if (t.txn_type === "expense" || (includeCash && t.txn_type === "cash_withdrawal")) {
        tEntry.outflow_minor += amt;
        heatmapMap.set(t.txn_date, (heatmapMap.get(t.txn_date) || 0) + amt);
        const cEntry = catTotals.get(t.category_id) || {
          category_id: t.category_id,
          name: t.category_name || "Uncategorized",
          color_token: t.category_color || "med",
          amount_minor: 0,
          count: 0,
        };
        cEntry.amount_minor += amt;
        cEntry.count += 1;
        catTotals.set(t.category_id, cEntry);

        const mName = t.enrichment_title || t.merchant_clean || "Unknown";
        const mEntry = merchantTotals.get(mName) || {
          merchant: mName,
          amount_minor: 0,
          count: 0,
          category: cEntry.name,
        };
        mEntry.amount_minor += amt;
        mEntry.count += 1;
        merchantTotals.set(mName, mEntry);
      } else if (t.txn_type === "refund") {
        tEntry.outflow_minor = Math.max(0, tEntry.outflow_minor - amt);
        const cEntry = catTotals.get(t.category_id);
        if (cEntry) cEntry.amount_minor = Math.max(0, cEntry.amount_minor - amt);
      } else if (t.txn_type === "investment_flow") {
        tEntry.investment_minor += amt;
      }
      trendMap.set(b, tEntry);
    }

    const trend = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([b, v]) => ({
        bucket: b,
        inflow_minor: v.inflow_minor,
        outflow_minor: v.outflow_minor,
        net_minor: v.inflow_minor - v.outflow_minor,
        investment_minor: v.investment_minor,
      }));

    const rec = this.getRecurringPayload();

    return {
      range: { label, from: startStr, to: endStr, bucket },
      kpis: {
        net_worth_minor: acctSummary.net_worth_minor,
        total_assets_minor: acctSummary.total_assets_minor,
        total_liabilities_minor: acctSummary.total_liabilities_minor,
        ...currKpis,
        prev: {
          inflow_minor: prevKpis.inflow_minor,
          true_spend_minor: prevKpis.true_spend_minor,
          net_savings_minor: prevKpis.net_savings_minor,
          savings_rate_pct: prevKpis.savings_rate_pct,
          investments_minor: prevKpis.investments_minor,
        },
      },
      trend,
      categories: Array.from(catTotals.values())
        .filter((c) => c.amount_minor > 0)
        .sort((a, b) => b.amount_minor - a.amount_minor),
      top_merchants: Array.from(merchantTotals.values())
        .sort((a, b) => b.amount_minor - a.amount_minor)
        .slice(0, 10),
      heatmap: Array.from(heatmapMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, amount_minor]) => ({ date, amount_minor })),
      recurring_summary: {
        active_count: rec.items.length,
        monthly_commitment_minor: rec.monthly_commitment_minor,
        upcoming: rec.items
          .filter((r) => r.direction === "debit")
          .slice(0, 6)
          .map((r) => ({
            id: r.id,
            merchant_clean: r.merchant_clean,
            cadence: r.cadence,
            typical_amount_minor: r.typical_amount_minor,
            next_expected_date: r.next_expected_date,
            price_changed: r.price_changed,
          })),
      },
      meta: {
        needs_review_count: this.transactions.filter((t) => t.needs_review).length,
        account_count: this.accounts.filter((a) => !a.is_archived).length,
        transaction_count: currTxns.length,
      },
    };
  }

  getReports(params: URLSearchParams): ReportsSummaryData {
    const { startStr, endStr, label } = this.resolveRange(params, "1Y");
    const txns = this.transactions.filter((t) => t.txn_date >= startStr && t.txn_date <= endStr);
    const acctData = this.getAccountsPayload();
    const liabIds = new Set(acctData.items.filter((a) => a.is_liability).map((a) => a.id));
    const includeCash = Boolean(this.user.cash_withdrawal_as_expense);

    const inflowBySource = new Map<string, number>();
    const expenseByCat = new Map<string, { name: string; color_token: string; amount_minor: number; count: number }>();
    const merchantsByCat = new Map<string, Map<string, number>>();
    const monthlyMap = new Map<
      string,
      { inflow_minor: number; outflow_minor: number; investment_minor: number; debt_repaid_minor: number }
    >();

    let totalInflow = 0;
    let grossExpense = 0;
    let totalRefunds = 0;
    let totalInvestments = 0;

    for (const t of txns) {
      const ym = t.txn_date.slice(0, 7);
      const mEntry = monthlyMap.get(ym) || {
        inflow_minor: 0,
        outflow_minor: 0,
        investment_minor: 0,
        debt_repaid_minor: 0,
      };
      const amt = this.txnAmountInBase(t);
      const catLow = (t.category_name || "").toLowerCase();

      if (
        (t.direction === "debit" &&
          ((t.linked_asset_account_id && liabIds.has(t.linked_asset_account_id)) ||
            catLow.includes("loan") ||
            catLow.includes("emi"))) ||
        (t.direction === "credit" && liabIds.has(t.account_id))
      ) {
        mEntry.debt_repaid_minor += amt;
      }

      if (t.txn_type === "transfer" && t.transfer_group_id) {
        monthlyMap.set(ym, mEntry);
        continue;
      }

      if (t.txn_type === "income" || (t.direction === "credit" && t.txn_type !== "refund" && t.txn_type !== "investment_flow")) {
        totalInflow += amt;
        mEntry.inflow_minor += amt;
        const src = t.category_name || "Uncategorized Inflow";
        inflowBySource.set(src, (inflowBySource.get(src) || 0) + amt);
      } else if (t.txn_type === "expense" || (includeCash && t.txn_type === "cash_withdrawal")) {
        grossExpense += amt;
        mEntry.outflow_minor += amt;
        const cname = t.category_name || "Uncategorized";
        const ce = expenseByCat.get(cname) || {
          name: cname,
          color_token: t.category_color || "med",
          amount_minor: 0,
          count: 0,
        };
        ce.amount_minor += amt;
        ce.count += 1;
        expenseByCat.set(cname, ce);

        const mMap = merchantsByCat.get(cname) || new Map<string, number>();
        const mName = (t.enrichment_title || t.merchant_clean || "Other").slice(0, 36);
        mMap.set(mName, (mMap.get(mName) || 0) + amt);
        merchantsByCat.set(cname, mMap);
      } else if (t.txn_type === "refund") {
        totalRefunds += amt;
        mEntry.outflow_minor = Math.max(0, mEntry.outflow_minor - amt);
        const ce = expenseByCat.get(t.category_name || "Uncategorized");
        if (ce) ce.amount_minor = Math.max(0, ce.amount_minor - amt);
      } else if (t.txn_type === "investment_flow") {
        totalInvestments += amt;
        mEntry.investment_minor += amt;
      }
      monthlyMap.set(ym, mEntry);
    }

    const trueSpend = Math.max(0, grossExpense - totalRefunds);
    const netSavings = totalInflow - trueSpend;
    const surplus = netSavings > 0 ? Math.max(0, netSavings - totalInvestments) : 0;
    const savingsRate = totalInflow > 0 ? Number(((netSavings / totalInflow) * 100).toFixed(1)) : 0;

    const sortedInflows = Array.from(inflowBySource.entries())
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    const topInflows = sortedInflows.slice(0, 6).map(([name, amount_minor]) => ({ name, amount_minor }));

    const sortedCats = Array.from(expenseByCat.values())
      .filter((c) => c.amount_minor > 0)
      .sort((a, b) => b.amount_minor - a.amount_minor);
    const topCats = sortedCats.slice(0, 7);
    const otherSpend = sortedCats.slice(7).reduce((acc, c) => acc + c.amount_minor, 0);
    if (otherSpend > 0) {
      topCats.push({ name: "Other Expenses", color_token: "med", amount_minor: otherSpend, count: 0 });
    }

    const subItems: { parent: string; name: string; amount_minor: number; color_token: string }[] = [];
    for (const ce of topCats.slice(0, 4)) {
      const mMap = merchantsByCat.get(ce.name);
      if (!mMap) continue;
      const top2 = Array.from(mMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2);
      for (const [mName, mAmt] of top2) {
        if (mAmt > 0) {
          subItems.push({ parent: ce.name, name: mName, amount_minor: mAmt, color_token: ce.color_token });
        }
      }
    }

    let months = monthKeysBetween(startStr, endStr);
    if (months.length > 24) months = months.slice(-24);

    const moneyInOut = months.map((ym) => {
      const m = monthlyMap.get(ym) || {
        inflow_minor: 0,
        outflow_minor: 0,
        investment_minor: 0,
        debt_repaid_minor: 0,
      };
      const net = m.inflow_minor - m.outflow_minor;
      const sr = m.inflow_minor > 0 ? Number(((net / m.inflow_minor) * 100).toFixed(1)) : 0;
      return {
        month: ym,
        inflow_minor: m.inflow_minor,
        outflow_minor: m.outflow_minor,
        investment_minor: m.investment_minor,
        net_minor: net,
        savings_rate_pct: sr,
      };
    });

    // Back-cast Net Worth & decreasing Debt trajectory
    let runningAssets = acctData.summary.total_assets_minor;
    let runningLiab = acctData.summary.total_liabilities_minor;
    const revPts: { month: string; assets_minor: number; liabilities_minor: number; net_worth_minor: number }[] = [];
    const revMonths = [...months].reverse();
    revMonths.forEach((ym, idx) => {
      revPts.push({
        month: ym,
        assets_minor: Math.max(0, runningAssets),
        liabilities_minor: Math.max(0, runningLiab),
        net_worth_minor: runningAssets - runningLiab,
      });
      if (idx < revMonths.length - 1) {
        const m = monthlyMap.get(ym) || {
          inflow_minor: 0,
          outflow_minor: 0,
          investment_minor: 0,
          debt_repaid_minor: 0,
        };
        const delta = m.inflow_minor - m.outflow_minor;
        runningAssets = Math.max(0, runningAssets - delta);
        runningLiab = Math.max(0, runningLiab + m.debt_repaid_minor);
      }
    });
    const series = revPts.reverse();
    const nwStart = series[0]?.net_worth_minor ?? acctData.summary.net_worth_minor;
    const nwEnd = series[series.length - 1]?.net_worth_minor ?? acctData.summary.net_worth_minor;
    const nwChange = nwEnd - nwStart;
    const nwChangePct = nwStart !== 0 ? Number(((nwChange / Math.abs(nwStart)) * 100).toFixed(1)) : 0;

    return {
      range: { label, from: startStr, to: endStr },
      sankey: {
        inflows: topInflows,
        total_inflow_minor: totalInflow,
        total_spend_minor: trueSpend,
        investments_minor: totalInvestments,
        surplus_minor: surplus,
        net_savings_minor: netSavings,
        categories: topCats,
        sub_items: subItems,
      },
      money_in_out: moneyInOut,
      net_worth: {
        current_minor: nwEnd,
        change_minor: nwChange,
        change_pct: nwChangePct,
        series,
      },
      income_statement: {
        inflow_minor: totalInflow,
        true_spend_minor: trueSpend,
        refunds_minor: totalRefunds,
        investments_minor: totalInvestments,
        net_savings_minor: netSavings,
        savings_rate_pct: savingsRate,
        income_rows: sortedInflows.map(([name, amount_minor]) => ({ name, amount_minor })),
        expense_rows: sortedCats,
      },
      balance_sheet: {
        summary: acctData.summary,
        assets: acctData.items.filter((a) => !a.is_liability),
        liabilities: acctData.items.filter((a) => a.is_liability),
      },
    };
  }

  getTransactions(params: URLSearchParams) {
    const q = (params.get("q") || "").trim().toLowerCase();
    const direction = params.get("direction");
    const txnType = params.get("txn_type");
    const accountId = params.get("account_id");
    const categoryId = params.get("category_id");
    const uncategorized = params.get("uncategorized") === "true";
    const needsReview = params.get("needs_review") === "true";
    const fromStr = params.get("from");
    const toStr = params.get("to");
    const sortBy = params.get("sort_by") || "date_desc";
    const limit = Math.max(1, Math.min(200, Number(params.get("limit") || 50)));
    const offset = Math.max(0, Number(params.get("offset") || 0));

    let list = this.transactions.filter((t) => {
      if (q) {
        const hay = `${t.merchant_clean} ${t.enrichment_title || ""} ${t.raw_narration} ${t.upi_remark} ${t.utr_ref || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (direction === "debit" || direction === "credit") {
        if (t.direction !== direction) return false;
      }
      if (txnType && t.txn_type !== txnType) return false;
      if (accountId && t.account_id !== Number(accountId)) return false;
      if (uncategorized && t.category_id !== null) return false;
      if (!uncategorized && categoryId && t.category_id !== Number(categoryId)) return false;
      if (needsReview && !t.needs_review) return false;
      if (fromStr && t.txn_date < fromStr) return false;
      if (toStr && t.txn_date > toStr) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "date_asc") return a.txn_date.localeCompare(b.txn_date) || a.id - b.id;
      if (sortBy === "amount_desc") return b.amount_minor - a.amount_minor;
      if (sortBy === "amount_asc") return a.amount_minor - b.amount_minor;
      if (sortBy === "merchant_asc") return a.merchant_clean.localeCompare(b.merchant_clean);
      return b.txn_date.localeCompare(a.txn_date) || b.id - a.id;
    });

    let creditMinor = 0;
    let debitMinor = 0;
    for (const t of list) {
      if (t.direction === "credit") creditMinor += this.txnAmountInBase(t);
      else debitMinor += this.txnAmountInBase(t);
    }

    return {
      total: list.length,
      limit,
      offset,
      summary: {
        credit_minor: creditMinor,
        debit_minor: debitMinor,
        net_minor: creditMinor - debitMinor,
      },
      items: list.slice(offset, offset + limit),
    };
  }

  getPlan(params: URLSearchParams): PlanOverviewData {
    const reqMonth = params.get("month");
    let year = this.today.getFullYear();
    let mon = this.today.getMonth();
    if (reqMonth && /^\d{4}-\d{2}$/.test(reqMonth)) {
      year = Number(reqMonth.slice(0, 4));
      mon = Number(reqMonth.slice(5, 7)) - 1;
    }
    const daysInMonth = new Date(year, mon + 1, 0).getDate();
    const isCurrentMonth = year === this.today.getFullYear() && mon === this.today.getMonth();
    const daysElapsed = isCurrentMonth ? Math.max(1, Math.min(daysInMonth, this.today.getDate())) : daysInMonth;
    const monthStr = `${year}-${String(mon + 1).padStart(2, "0")}`;

    const monthTxns = this.transactions.filter((t) => t.txn_date.startsWith(monthStr));
    const spentByCat = new Map<number, number>();
    const includeCash = Boolean(this.user.cash_withdrawal_as_expense);
    for (const t of monthTxns) {
      if ((t.txn_type === "transfer" && t.transfer_group_id) || t.category_id === null) continue;
      const amt = this.txnAmountInBase(t);
      if (t.txn_type === "expense" || (includeCash && t.txn_type === "cash_withdrawal")) {
        spentByCat.set(t.category_id, (spentByCat.get(t.category_id) || 0) + amt);
      } else if (t.txn_type === "refund") {
        spentByCat.set(t.category_id, Math.max(0, (spentByCat.get(t.category_id) || 0) - amt));
      }
    }

    const catById = new Map(this.categories.map((c) => [c.id, c]));
    let totalBudgeted = 0;
    let totalSpent = 0;
    const budgetItems: BudgetItem[] = this.budgets.map((b) => {
      const cat = catById.get(b.category_id);
      const spent = spentByCat.get(b.category_id) || 0;
      totalBudgeted += b.monthly_limit_minor;
      totalSpent += spent;
      const pct = b.monthly_limit_minor > 0 ? Number(((spent / b.monthly_limit_minor) * 100).toFixed(1)) : 0;
      const projected = spent > 0 ? Math.round((spent / daysElapsed) * daysInMonth) : 0;
      const status: "ok" | "warning" | "over" =
        spent > b.monthly_limit_minor ? "over" : pct >= b.alert_threshold_pct ? "warning" : "ok";
      return {
        id: b.id,
        category_id: b.category_id,
        category_name: cat?.name || "Category",
        color_token: cat?.color_token || "iris",
        monthly_limit_minor: b.monthly_limit_minor,
        spent_minor: spent,
        remaining_minor: b.monthly_limit_minor - spent,
        projected_minor: projected,
        pct_used: pct,
        alert_threshold_pct: b.alert_threshold_pct,
        status,
        notes: b.notes,
      };
    });

    const acctData = this.getAccountsPayload();
    const acctById = new Map(acctData.items.map((a) => [a.id, a]));
    const goalItems: FinancialGoalItem[] = this.goals.map((g) => {
      const linked = g.linked_account_id ? acctById.get(g.linked_account_id) : undefined;
      const curr = linked ? linked.converted_balance_minor ?? linked.current_balance_minor : g.current_minor;
      const pct = g.target_minor > 0 ? Math.min(100, Number(((curr / g.target_minor) * 100).toFixed(1))) : 0;
      const remaining = Math.max(0, g.target_minor - curr);
      let monthsRem: number | null = null;
      let reqMonthly: number | null = null;
      if (g.target_date) {
        const deltaDays = Math.max(0, Math.round((parseIso(g.target_date).getTime() - this.today.getTime()) / 86_400_000));
        monthsRem = Math.max(1, Math.ceil(deltaDays / 30));
        reqMonthly = remaining > 0 ? Math.floor(remaining / monthsRem) : 0;
      }
      return {
        id: g.id,
        name: g.name,
        icon: g.icon,
        target_minor: g.target_minor,
        current_minor: curr,
        remaining_minor: remaining,
        monthly_contribution_minor: g.monthly_contribution_minor,
        required_monthly_minor: reqMonthly,
        months_remaining: monthsRem,
        target_date: g.target_date,
        linked_account_id: g.linked_account_id,
        linked_account_name: linked?.name ?? null,
        pct_complete: pct,
        status: curr >= g.target_minor ? "completed" : g.status,
        notes: g.notes,
      };
    });

    // 6-month baseline for FIRE simulator
    const sixMoStart = isoDate(addDays(this.today, -180));
    const recent = this.transactions.filter((t) => t.txn_date >= sixMoStart);
    const activeMos = Math.max(1, new Set(recent.map((t) => t.txn_date.slice(0, 7))).size);
    const k6 = this.computeKpis(recent);
    const avgInflow = Math.floor(k6.inflow_minor / activeMos);
    const avgSpend = Math.floor(k6.true_spend_minor / activeMos);
    const avgSav = Math.max(0, avgInflow - avgSpend);
    const annualSpend = avgSpend * 12;

    return {
      month: monthStr,
      days_elapsed: daysElapsed,
      days_in_month: daysInMonth,
      budget_summary: {
        total_budgeted_minor: totalBudgeted,
        total_spent_minor: totalSpent,
        remaining_minor: totalBudgeted - totalSpent,
        over_budget_count: budgetItems.filter((b) => b.status === "over").length,
      },
      budgets: budgetItems,
      goals: goalItems,
      fire_baseline: {
        current_net_worth_minor: acctData.summary.net_worth_minor,
        avg_monthly_inflow_minor: avgInflow,
        avg_monthly_spend_minor: avgSpend,
        avg_monthly_savings_minor: avgSav,
        annual_spend_minor: annualSpend,
        fire_target_25x_minor: annualSpend * 25,
      },
    };
  }

  getFxPayload(): FxRatesData {
    const base = this.baseCurrency();
    const basePerUsd = this.fxRates[base] || 1;
    return {
      base_currency: base,
      supported_currencies: FIXTURE_FX_RATES.supported_currencies,
      rates: FIXTURE_FX_RATES.supported_currencies.map((cur) => {
        const curPerUsd = this.fxRates[cur] || 1;
        return {
          currency: cur,
          rate_per_usd: curPerUsd.toFixed(4),
          rate_to_base: (basePerUsd / curPerUsd).toFixed(4),
          source: this.fxSource[cur] || "default",
          updated_at: this.fxSource[cur] === "frankfurter" ? new Date().toISOString() : null,
        };
      }),
    };
  }

  previewRule(body: { match_field?: string; match_type?: string; pattern?: string }): RulePreviewResult {
    const field = body.match_field || "merchant_clean";
    const type = body.match_type || "contains";
    const pat = (body.pattern || "").trim();
    if (!pat) return { matched_count: 0, sample_merchants: [] };

    let regex: RegExp | null = null;
    if (type === "regex") {
      try {
        regex = new RegExp(pat, "i");
      } catch {
        throw new Error("Invalid regular expression pattern");
      }
    }

    const matched = this.transactions.filter((t) => {
      const target =
        field === "raw_narration"
          ? t.raw_narration
          : field === "upi_remark"
            ? t.upi_remark
            : t.merchant_clean;
      if (type === "exact") return target.toLowerCase() === pat.toLowerCase();
      if (type === "regex" && regex) return regex.test(target);
      return target.toLowerCase().includes(pat.toLowerCase());
    });

    const samples = Array.from(new Set(matched.map((t) => t.merchant_clean))).slice(0, 5);
    return { matched_count: matched.length, sample_merchants: samples };
  }

  handleRequest(path: string, method: string, body?: unknown): unknown {
    const [clean, queryStr] = path.split("?");
    const params = new URLSearchParams(queryStr || "");
    const b = (typeof body === "object" && body ? body : {}) as Record<string, unknown>;

    if (clean === "/api/v1/overview") return this.getOverview(params);
    if (clean === "/api/v1/reports/summary") return this.getReports(params);
    if (clean === "/api/v1/plan/overview") return this.getPlan(params);
    if (clean === "/api/v1/recurring" && method === "GET") return this.getRecurringPayload();
    if (clean === "/api/v1/imports" && method === "GET") return { items: this.imports };
    if (clean === "/api/v1/review-queue" && method === "GET") return this.reviewQueue;

    // Accounts CRUD
    if (clean === "/api/v1/accounts" && method === "GET") return this.getAccountsPayload();
    if (clean === "/api/v1/accounts" && method === "POST") {
      const kind = (String(b.kind || "savings") as AccountKind);
      const isLiab = ["credit_card", "loan", "mortgage", "auto_loan", "other_liability"].includes(kind);
      const created: AccountItem = {
        id: Date.now(),
        name: String(b.name || "New Account"),
        kind,
        institution: String(b.institution || ""),
        account_mask: String(b.account_mask || ""),
        currency: String(b.currency || this.baseCurrency()).toUpperCase(),
        is_liability: isLiab,
        current_balance_minor: Number(b.current_balance_minor || 0),
        balance_as_of: isoDate(this.today),
        metadata: (b.metadata as Record<string, unknown>) || {},
        is_archived: false,
        pending_links: 0,
      };
      this.accounts = [...this.accounts, created];
      return created;
    }
    if (clean.match(/^\/api\/v1\/accounts\/\d+$/) && method === "PATCH") {
      const id = Number(clean.split("/").pop());
      this.accounts = this.accounts.map((a) =>
        a.id === id
          ? {
              ...a,
              name: b.name != null ? String(b.name) : a.name,
              institution: b.institution != null ? String(b.institution) : a.institution,
              account_mask: b.account_mask != null ? String(b.account_mask) : a.account_mask,
              currency: b.currency != null ? String(b.currency).toUpperCase() : a.currency,
              current_balance_minor:
                b.current_balance_minor != null ? Number(b.current_balance_minor) : a.current_balance_minor,
              metadata: b.metadata != null ? (b.metadata as Record<string, unknown>) : a.metadata,
            }
          : a,
      );
      return this.accounts.find((a) => a.id === id) || { ok: true };
    }

    // Categories
    if (clean === "/api/v1/categories" && method === "GET") return { items: this.categories };
    if (clean === "/api/v1/categories" && method === "POST") {
      const created: CategoryItem = {
        id: Date.now(),
        parent_id: null,
        name: String(b.name || "Custom"),
        kind: (String(b.kind || "expense") as CategoryItem["kind"]),
        icon: "tag",
        color_token: String(b.color_token || "mint"),
        is_system: false,
      };
      this.categories = [...this.categories, created];
      return created;
    }

    // Rules
    if (clean === "/api/v1/rules" && method === "GET") return { items: this.rules };
    if (clean === "/api/v1/rules/preview" && method === "POST") {
      return this.previewRule(b as { match_field?: string; match_type?: string; pattern?: string });
    }
    if (clean === "/api/v1/rules" && method === "POST") {
      const created: MerchantRuleItem = {
        id: Date.now(),
        match_field: (b.match_field as MerchantRuleItem["match_field"]) || "merchant_clean",
        match_type: (b.match_type as MerchantRuleItem["match_type"]) || "contains",
        pattern: String(b.pattern || ""),
        category_id: typeof b.category_id === "number" ? b.category_id : null,
        txn_type_override: null,
        linked_asset_account_id: null,
        priority: Number(b.priority || 100),
        created_from_review: false,
      };
      this.rules = [...this.rules, created];
      return { ...created, updated_transactions: this.previewRule(created).matched_count };
    }
    if (clean.startsWith("/api/v1/rules/") && method === "DELETE") {
      const id = Number(clean.split("/").pop());
      this.rules = this.rules.filter((r) => r.id !== id);
      return { ok: true };
    }

    // Transactions CRUD + Split
    if (clean === "/api/v1/transactions" && method === "GET") return this.getTransactions(params);
    if (clean === "/api/v1/transactions" && method === "POST") {
      const acct = this.accounts.find((a) => a.id === Number(b.account_id));
      const cat = this.categories.find((c) => c.id === Number(b.category_id));
      const created: TransactionItem = {
        id: Date.now(),
        account_id: Number(b.account_id || 1),
        account_name: acct?.name || "Kotak 811 Savings",
        txn_date: String(b.txn_date || isoDate(this.today)),
        txn_time: null,
        direction: b.direction === "credit" ? "credit" : "debit",
        amount_minor: Number(b.amount_minor || 0),
        running_balance_minor: null,
        txn_type: (String(b.txn_type || "expense") as TransactionItem["txn_type"]),
        raw_narration: `Manual entry: ${String(b.merchant_clean || "")}`,
        merchant_clean: String(b.merchant_clean || "Manual Entry"),
        enrichment_title: null,
        upi_remark: "",
        payment_channel: "manual",
        utr_ref: null,
        category_id: cat?.id ?? null,
        category_name: cat?.name || "Uncategorized",
        category_color: cat?.color_token || "med",
        categorized_by: "user",
        confidence: 1.0,
        needs_review: false,
        transfer_group_id: null,
        linked_asset_account_id: null,
        notes: String(b.notes || ""),
      };
      this.transactions = [created, ...this.transactions];
      return created;
    }
    if (clean.match(/^\/api\/v1\/transactions\/\d+$/) && method === "PATCH") {
      const id = Number(clean.split("/").pop());
      const cat = b.category_id != null ? this.categories.find((c) => c.id === Number(b.category_id)) : undefined;
      this.transactions = this.transactions.map((t) =>
        t.id === id
          ? {
              ...t,
              category_id: cat ? cat.id : t.category_id,
              category_name: cat ? cat.name : t.category_name,
              category_color: cat ? cat.color_token : t.category_color,
              needs_review: false,
            }
          : t,
      );
      return this.transactions.find((t) => t.id === id) || { ok: true };
    }
    if (clean.match(/^\/api\/v1\/transactions\/\d+\/split$/) && method === "POST") {
      const txnId = Number(clean.split("/")[4]);
      const parent = this.transactions.find((t) => t.id === txnId);
      const splits =
        (b.splits as { amount_minor: number; category_id: number | null; merchant_clean?: string; notes?: string }[]) ||
        [];
      if (parent && splits.length >= 2) {
        const replacement = splits.map((s, idx) => {
          const cat = this.categories.find((c) => c.id === s.category_id);
          return {
            ...parent,
            id: idx === 0 ? parent.id : Date.now() + idx,
            amount_minor: s.amount_minor,
            category_id: cat?.id ?? null,
            category_name: cat?.name || "Uncategorized",
            category_color: cat?.color_token || "med",
            merchant_clean: s.merchant_clean || parent.merchant_clean,
            notes: s.notes || "",
          };
        });
        this.transactions = this.transactions.flatMap((t) => (t.id === txnId ? replacement : [t]));
        return { items: replacement };
      }
      return { items: [] };
    }
    if (clean.match(/^\/api\/v1\/transactions\/\d+$/) && method === "DELETE") {
      const id = Number(clean.split("/").pop());
      this.transactions = this.transactions.filter((t) => t.id !== id);
      return { ok: true };
    }

    // Plan Budgets & Goals CRUD
    if (clean === "/api/v1/plan/budgets" && method === "POST") {
      const cid = Number(b.category_id);
      const existing = this.budgets.find((x) => x.category_id === cid);
      if (existing) {
        existing.monthly_limit_minor = Number(b.monthly_limit_minor);
        existing.alert_threshold_pct = Number(b.alert_threshold_pct || 80);
      } else {
        this.budgets.push({
          id: Date.now(),
          category_id: cid,
          monthly_limit_minor: Number(b.monthly_limit_minor),
          alert_threshold_pct: Number(b.alert_threshold_pct || 80),
          notes: String(b.notes || ""),
        });
      }
      return { ok: true };
    }
    if (clean.match(/^\/api\/v1\/plan\/budgets\/\d+$/) && method === "DELETE") {
      const id = Number(clean.split("/").pop());
      this.budgets = this.budgets.filter((x) => x.id !== id);
      return { ok: true };
    }
    if (clean === "/api/v1/plan/goals" && method === "POST") {
      this.goals.push({
        id: Date.now(),
        name: String(b.name || "Goal"),
        icon: String(b.icon || "target"),
        target_minor: Number(b.target_minor || 1_000_000),
        current_minor: Number(b.current_minor || 0),
        monthly_contribution_minor: Number(b.monthly_contribution_minor || 0),
        target_date: b.target_date ? String(b.target_date) : null,
        linked_account_id: typeof b.linked_account_id === "number" ? b.linked_account_id : null,
        status: "active",
        notes: String(b.notes || ""),
      });
      return { ok: true };
    }
    if (clean.match(/^\/api\/v1\/plan\/goals\/\d+$/) && method === "DELETE") {
      const id = Number(clean.split("/").pop());
      this.goals = this.goals.filter((x) => x.id !== id);
      return { ok: true };
    }

    // Settings, AI Costs & FX
    if (clean === "/api/v1/settings" && method === "GET") return this.settings;
    if (clean === "/api/v1/settings" && method === "PATCH") {
      if (b.default_currency) {
        const cur = String(b.default_currency).toUpperCase();
        this.settings.default_currency = cur;
        this.user.default_currency = cur;
      }
      if (b.fy_start_month != null) {
        this.settings.fy_start_month = Number(b.fy_start_month);
        this.user.fy_start_month = Number(b.fy_start_month);
      }
      if (b.auto_purge_files != null) this.settings.auto_purge_files = Boolean(b.auto_purge_files);
      if (b.cash_withdrawal_as_expense != null) {
        this.settings.cash_withdrawal_as_expense = Boolean(b.cash_withdrawal_as_expense);
        this.user.cash_withdrawal_as_expense = Boolean(b.cash_withdrawal_as_expense);
      }
      if (b.llm_provider) this.settings.llm_provider = b.llm_provider as UserSettingsData["llm_provider"];
      if (b.llm_base_url != null) this.settings.llm_base_url = String(b.llm_base_url);
      if (b.models && typeof b.models === "object") {
        this.settings.models = { ...this.settings.models, ...(b.models as UserSettingsData["models"]) };
      }
      return this.settings;
    }
    if (clean === "/api/v1/settings/ai-costs") return this.aiCosts;
    if (clean === "/api/v1/settings/fx-rates" && method === "GET") return this.getFxPayload();
    if (clean === "/api/v1/settings/fx-rates/refresh" && method === "POST") {
      for (const cur of Object.keys(this.fxRates)) {
        this.fxSource[cur] = "frankfurter";
      }
      return this.getFxPayload();
    }
    if (clean === "/api/v1/settings/fx-rates" && method === "PUT") {
      const cur = String(b.currency || "").toUpperCase();
      const rate = Number(b.rate_per_usd);
      if (cur && rate > 0) {
        this.fxRates[cur] = rate;
        this.fxSource[cur] = "manual";
      }
      return this.getFxPayload();
    }

    return null;
  }
}

let _engine: DemoVaultEngine | null = null;
export function getDemoEngine(): DemoVaultEngine {
  if (!_engine) _engine = new DemoVaultEngine();
  return _engine;
}
