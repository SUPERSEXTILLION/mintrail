import {
  FIXTURE_ACCOUNTS,
  FIXTURE_AI_COSTS,
  FIXTURE_AUTH_CONFIG,
  FIXTURE_CATEGORIES,
  FIXTURE_FX_RATES,
  FIXTURE_IMPORTS,
  FIXTURE_OVERVIEW,
  FIXTURE_PLAN,
  FIXTURE_RECURRING,
  FIXTURE_REPORTS,
  FIXTURE_REVIEW_QUEUE,
  FIXTURE_RULES,
  FIXTURE_SETTINGS,
  FIXTURE_TRANSACTIONS,
  FIXTURE_USER,
  isFixtureMode,
} from "../dev/fixtures";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let demoTxns = [...FIXTURE_TRANSACTIONS];
let demoRules = [...FIXTURE_RULES];
let demoCats = [...FIXTURE_CATEGORIES];

function fixtureResponse(path: string, method: string, body?: unknown): unknown {
  const clean = path.split("?")[0];
  if (clean === "/api/v1/auth/config") return FIXTURE_AUTH_CONFIG;
  if (clean === "/api/v1/auth/me") {
    const signedOut = new URLSearchParams(window.location.search).get("signedout") === "1";
    if (signedOut) throw new ApiError(401, "Authentication required");
    return FIXTURE_USER;
  }
  if (clean === "/api/v1/overview") return FIXTURE_OVERVIEW;
  if (clean === "/api/v1/reports/summary") return FIXTURE_REPORTS;
  if (clean === "/api/v1/plan/overview") return FIXTURE_PLAN;
  if (clean === "/api/v1/accounts" && method === "GET") return FIXTURE_ACCOUNTS;
  if (clean === "/api/v1/categories" && method === "GET") return { items: demoCats };
  if (clean === "/api/v1/categories" && method === "POST" && typeof body === "object" && body) {
    const b = body as { name?: string; kind?: "expense" | "income" | "transfer" | "investment"; color_token?: string };
    const created = {
      id: Date.now(),
      parent_id: null,
      name: b.name || "Custom",
      kind: b.kind || "expense",
      icon: "tag",
      color_token: b.color_token || "mint",
      is_system: false,
    };
    demoCats = [...demoCats, created];
    return created;
  }
  if (clean === "/api/v1/rules" && method === "GET") return { items: demoRules };
  if (clean === "/api/v1/rules" && method === "POST" && typeof body === "object" && body) {
    const b = body as Record<string, unknown>;
    const created = {
      id: Date.now(),
      match_field: (b.match_field as "merchant_clean" | "raw_narration" | "upi_remark") || "merchant_clean",
      match_type: (b.match_type as "exact" | "contains" | "regex") || "contains",
      pattern: String(b.pattern || ""),
      category_id: typeof b.category_id === "number" ? b.category_id : null,
      txn_type_override: null,
      linked_asset_account_id: null,
      priority: Number(b.priority || 100),
      created_from_review: false,
    };
    demoRules = [...demoRules, created];
    return { ...created, updated_transactions: 1 };
  }
  if (clean.startsWith("/api/v1/rules/") && method === "DELETE") {
    const id = Number(clean.split("/").pop());
    demoRules = demoRules.filter((r) => r.id !== id);
    return { ok: true };
  }
  if (clean === "/api/v1/transactions" && method === "GET") {
    return { total: demoTxns.length, limit: 100, offset: 0, items: demoTxns };
  }
  if (clean === "/api/v1/transactions" && method === "POST" && typeof body === "object" && body) {
    const b = body as Record<string, unknown>;
    const acct = FIXTURE_ACCOUNTS.items.find((a) => a.id === Number(b.account_id));
    const cat = demoCats.find((c) => c.id === Number(b.category_id));
    const created = {
      id: Date.now(),
      account_id: Number(b.account_id || 1),
      account_name: acct?.name || "Kotak 811 Savings",
      txn_date: String(b.txn_date || "2026-03-31"),
      txn_time: null,
      direction: (b.direction === "credit" ? "credit" : "debit") as "debit" | "credit",
      amount_minor: Number(b.amount_minor || 0),
      running_balance_minor: null,
      txn_type: (String(b.txn_type || "expense") as "expense" | "income" | "transfer" | "investment_flow" | "refund" | "cash_withdrawal"),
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
    demoTxns = [created, ...demoTxns];
    return created;
  }
  if (clean.match(/^\/api\/v1\/transactions\/\d+\/split$/) && method === "POST" && typeof body === "object" && body) {
    const txnId = Number(clean.split("/")[4]);
    const parent = demoTxns.find((t) => t.id === txnId);
    const splits = ((body as { splits?: { amount_minor: number; category_id: number | null; merchant_clean?: string; notes?: string }[] }).splits) || [];
    if (parent && splits.length >= 2) {
      const replacement = splits.map((s, idx) => {
        const cat = demoCats.find((c) => c.id === s.category_id);
        return {
          ...parent,
          id: idx === 0 ? parent.id : Date.now() + idx,
          amount_minor: s.amount_minor,
          category_id: cat?.id ?? null,
          category_name: cat?.name || "Uncategorized",
          merchant_clean: s.merchant_clean || parent.merchant_clean,
          notes: s.notes || "",
        };
      });
      demoTxns = demoTxns.flatMap((t) => (t.id === txnId ? replacement : [t]));
      return { items: replacement };
    }
    return { items: [] };
  }
  if (clean.match(/^\/api\/v1\/transactions\/\d+$/) && method === "DELETE") {
    const txnId = Number(clean.split("/").pop());
    demoTxns = demoTxns.filter((t) => t.id !== txnId);
    return { ok: true };
  }
  if (clean === "/api/v1/imports" && method === "GET") return { items: FIXTURE_IMPORTS };
  if (clean === "/api/v1/review-queue" && method === "GET") return FIXTURE_REVIEW_QUEUE;
  if (clean === "/api/v1/recurring" && method === "GET") return FIXTURE_RECURRING;
  if (clean === "/api/v1/settings" && method === "GET") return FIXTURE_SETTINGS;
  if (clean === "/api/v1/settings/ai-costs" && method === "GET") return FIXTURE_AI_COSTS;
  if (clean === "/api/v1/settings/fx-rates" || clean === "/api/v1/settings/fx-rates/refresh") {
    return FIXTURE_FX_RATES;
  }
  if (clean === "/api/v1/rules/preview" && method === "POST") {
    return {
      matched_count: 2,
      sample_merchants: demoTxns.slice(0, 2).map((t) => t.merchant_clean),
    };
  }
  if (clean === "/api/v1/advisor/ask" && method === "POST") {
    return {
      answer:
        "Your March savings rate improved to 61.9% (+5.0 pts vs prior month). Food & Dining (₹8,120) and Groceries (₹6,480) were your top discretionary categories, while ₹22,000 flowed into RD, Gold, and Chit investments.",
      model: "gemini-4-hydrogen",
      estimated_cost_usd: 0.0021,
    };
  }
  if (method !== "GET") {
    return { ok: true, id: Date.now(), ...(typeof body === "object" && body ? body : {}) };
  }
  return {};
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; formData?: FormData } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  if (isFixtureMode()) {
    return fixtureResponse(path, method, options.body) as T;
  }

  const headers: Record<string, string> = {};
  let reqBody: BodyInit | undefined;
  if (options.formData) {
    reqBody = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    reqBody = JSON.stringify(options.body);
  }

  const resp = await fetch(path, {
    method,
    headers,
    body: reqBody,
    credentials: "include",
  });

  if (!resp.ok) {
    let msg = `Request failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(resp.status, msg);
  }

  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}
