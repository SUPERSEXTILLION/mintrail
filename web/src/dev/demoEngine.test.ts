import { describe, expect, it } from "vitest";
import { getDemoEngine } from "./demoEngine";

describe("18-month dynamic demo vault engine", () => {
  it("recomputes Overview KPIs and bucket granularity across 7d, 1M, 6M, 1Y, and All", () => {
    const engine = getDemoEngine();
    const d7 = engine.getOverview(new URLSearchParams("range=7d"));
    const m1 = engine.getOverview(new URLSearchParams("range=1M"));
    const m6 = engine.getOverview(new URLSearchParams("range=6M"));
    const y1 = engine.getOverview(new URLSearchParams("range=1Y"));
    const all = engine.getOverview(new URLSearchParams("range=All"));

    expect(d7.range.bucket).toBe("day");
    expect(m6.range.bucket).toBe("week");
    expect(y1.range.bucket).toBe("month");

    expect(m1.kpis.true_spend_minor).toBeGreaterThan(d7.kpis.true_spend_minor);
    expect(m6.kpis.true_spend_minor).toBeGreaterThan(m1.kpis.true_spend_minor);
    expect(y1.kpis.true_spend_minor).toBeGreaterThan(m6.kpis.true_spend_minor);
    expect(all.kpis.true_spend_minor).toBeGreaterThan(y1.kpis.true_spend_minor);

    expect(m6.meta.transaction_count).toBeGreaterThan(m1.meta.transaction_count);
    expect(y1.meta.transaction_count).toBeGreaterThan(m6.meta.transaction_count);
  });

  it("recomputes Reports Sankey, Money In/Out, and decreasing Debt curve across ranges", () => {
    const engine = getDemoEngine();
    const m3 = engine.getReports(new URLSearchParams("range=3M"));
    const y1 = engine.getReports(new URLSearchParams("range=1Y"));

    expect(y1.money_in_out.length).toBeGreaterThan(m3.money_in_out.length);
    expect(y1.sankey.total_inflow_minor).toBeGreaterThan(m3.sankey.total_inflow_minor);
    // Liabilities should decrease over time (earlier months had higher remaining loan balance)
    const firstLiab = y1.net_worth.series[0].liabilities_minor;
    const lastLiab = y1.net_worth.series[y1.net_worth.series.length - 1].liabilities_minor;
    expect(firstLiab).toBeGreaterThan(lastLiab);
  });

  it("filters transactions and previews merchant rules dynamically", () => {
    const engine = getDemoEngine();
    const swiggy = engine.getTransactions(new URLSearchParams("q=swiggy&limit=50"));
    expect(swiggy.total).toBeGreaterThan(5);
    expect(swiggy.items.every((t) => `${t.merchant_clean} ${t.raw_narration}`.toLowerCase().includes("swiggy"))).toBe(true);

    const preview = engine.previewRule({ match_field: "merchant_clean", match_type: "contains", pattern: "blinkit" });
    expect(preview.matched_count).toBeGreaterThan(5);
  });
});
