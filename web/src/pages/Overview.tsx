import { Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useSession } from "../app/session";
import AdvisorDrawer from "../components/AdvisorDrawer";
import KpiCard from "../components/KpiCard";
import RangePicker, { useUrlRange } from "../components/RangePicker";
import SpendHeatmap from "../components/SpendHeatmap";
import { Badge, Button, Card, ErrorState, PageHeader, Skeleton } from "../components/kit";
import { api } from "../lib/api";
import { formatCompactMoney, formatMoney } from "../lib/format";
import { prevPhrase, rangeLabel, rangeToQuery, type Range } from "../lib/range";
import type { OverviewData } from "../lib/types";

const CashFlowChart = lazy(() => import("../components/CashFlowChart"));
const CategoryDonut = lazy(() => import("../components/CategoryDonut"));

export default function OverviewPage() {
  const { me } = useSession();
  const [range, setRange] = useUrlRange();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const lastRef = useRef<{ range: Range; data: OverviewData } | null>(null);
  const location = useLocation();
  const suffix = location.search.includes("fixtures=1") ? "?fixtures=1" : "";

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<OverviewData>(`/api/v1/overview?${rangeToQuery(range)}`);
      setData(res);
      lastRef.current = { range, data: res };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load overview");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeToQuery(range)]);

  const view = data ? { range, data } : loading && lastRef.current ? lastRef.current : null;
  const currency = me?.default_currency || "INR";

  return (
    <div className="relative space-y-5">
      <div
        className="pointer-events-none absolute -top-20 -left-16 h-[220px] w-[min(520px,100%)]"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse at 30% 50%, color-mix(in srgb, var(--color-iris) 16%, transparent), color-mix(in srgb, var(--color-ember) 6%, transparent) 50%, transparent 70%)",
        }}
      />

      <PageHeader
        title="Overview"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>Unified net worth and cash flow</span>
            <span className="inline-flex items-center gap-1.5 text-xs">
              <span className="size-2 rounded-pill bg-mint shadow-[0_0_8px_var(--color-mint)]" aria-hidden />
              Live
            </span>
            {view && view.data.meta.needs_review_count > 0 && (
              <Link to={`/imports${suffix}`}>
                <Badge tone="med">{view.data.meta.needs_review_count} need review</Badge>
              </Link>
            )}
          </span>
        }
        actions={
          <>
            <RangePicker range={range} onChange={setRange} />
            <Button variant="primary" size="sm" onClick={() => setAdvisorOpen(true)}>
              <Sparkles className="size-3.5" />
              <span>Ask AI</span>
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : !view ? (
        <div role="status" aria-label="Loading overview" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[124px]" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Skeleton className="h-[310px]" />
            <Skeleton className="h-[310px]" />
          </div>
        </div>
      ) : (
        <div
          aria-busy={loading}
          className={loading ? "space-y-5 opacity-60 transition-opacity" : "space-y-5 transition-opacity"}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Net Worth"
              valueMinor={view.data.kpis.net_worth_minor}
              currency={currency}
              dotColor="var(--color-iris)"
              href={`/accounts${suffix}`}
              note={`Assets ${formatCompactMoney(view.data.kpis.total_assets_minor, currency)} - Debt ${formatCompactMoney(view.data.kpis.total_liabilities_minor, currency)}`}
            />
            <KpiCard
              label="Total Inflow"
              valueMinor={view.data.kpis.inflow_minor}
              prevMinor={view.data.kpis.prev.inflow_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-mint)"
              compare={prevPhrase(view.range)}
            />
            <KpiCard
              label="True Spend"
              valueMinor={view.data.kpis.true_spend_minor}
              prevMinor={view.data.kpis.prev.true_spend_minor}
              dir="upBad"
              currency={currency}
              dotColor="var(--color-ember)"
              compare={prevPhrase(view.range)}
              href={`/transactions${suffix}`}
              note={
                view.data.kpis.refunds_minor > 0
                  ? `Net of ${formatCompactMoney(view.data.kpis.refunds_minor, currency)} refunds`
                  : "Excludes self-transfers"
              }
            />
            <KpiCard
              label="Net Savings"
              valueMinor={view.data.kpis.net_savings_minor}
              prevMinor={view.data.kpis.prev.net_savings_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-mint)"
              note={`Savings rate: ${view.data.kpis.savings_rate_pct}%`}
            />
            <KpiCard
              label="Investments Added"
              valueMinor={view.data.kpis.investments_minor}
              prevMinor={view.data.kpis.prev.investments_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-violet)"
              compare={prevPhrase(view.range)}
              note={`ATM cash: ${formatCompactMoney(view.data.kpis.cash_withdrawals_minor, currency)}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Card
              title={`Cash flow (${view.data.range.bucket})`}
              subtitle="Inflow vs true spend and wealth allocations"
              action={<span className="text-xs text-t3">{rangeLabel(view.range)}</span>}
            >
              <Suspense fallback={<Skeleton className="h-64" />}>
                <CashFlowChart trend={view.data.trend} currency={currency} />
              </Suspense>
            </Card>

            <Card title="Spend by category" subtitle="Excluding internal self-transfers">
              <Suspense fallback={<Skeleton className="h-44" />}>
                <CategoryDonut categories={view.data.categories} currency={currency} />
              </Suspense>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Top merchants" subtitle={rangeLabel(view.range)}>
              {view.data.top_merchants.length === 0 ? (
                <p className="py-8 text-center text-xs text-t3">No merchant activity in range.</p>
              ) : (
                <ul className="space-y-2.5">
                  {view.data.top_merchants.slice(0, 6).map((m) => (
                    <li key={m.merchant} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-t1">{m.merchant}</div>
                        <div className="text-[11px] text-t3">
                          {m.category} · {m.count} txns
                        </div>
                      </div>
                      <span className="shrink-0 font-medium text-t1 tabular-nums">
                        {formatMoney(m.amount_minor, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Daily spend heatmap" subtitle="Last 28 active days in window">
              <SpendHeatmap cells={view.data.heatmap} currency={currency} />
            </Card>

            <Card
              title="Recurring commitments"
              subtitle={`${view.data.recurring_summary.active_count} active series`}
              action={
                <Link to={`/recurring${suffix}`} className="text-xs text-iris hover:underline">
                  View all
                </Link>
              }
            >
              <div className="mb-3 rounded-input border border-line bg-void px-3 py-2">
                <div className="text-[11px] text-t3">Estimated monthly fixed outflow</div>
                <div className="display text-lg font-medium text-t1 tabular-nums">
                  {formatMoney(view.data.recurring_summary.monthly_commitment_minor, currency)}
                </div>
              </div>
              <ul className="space-y-2">
                {view.data.recurring_summary.upcoming.slice(0, 4).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="truncate text-t1">{r.merchant_clean}</div>
                      <div className="text-[11px] text-t3">
                        {r.cadence} · next {r.next_expected_date || "TBD"}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {r.price_changed && <Badge tone="ember">Changed</Badge>}
                      <span className="font-medium text-t1 tabular-nums">
                        {formatCompactMoney(r.typical_amount_minor, currency)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      <AdvisorDrawer open={advisorOpen} onOpenChange={setAdvisorOpen} range={range} />
    </div>
  );
}
