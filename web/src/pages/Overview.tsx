import { Sparkles } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useSession } from "../app/session";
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
const AdvisorDrawer = lazy(() => import("../components/AdvisorDrawer"));

export default function OverviewPage() {
  const { me } = useSession();
  const [range, setRange] = useUrlRange();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisorMounted, setAdvisorMounted] = useState(false);

  const handleAdvisorOpen = (open: boolean) => {
    if (open) setAdvisorMounted(true);
    setAdvisorOpen(open);
  };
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
    <div className="space-y-8">
      <PageHeader
        eyebrow="Wealth Telemetry · Live Ledger"
        title="Overview"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            <span>Unified net worth and true cash flow</span>
            <span className="mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-signal">
              <span className="size-2 rounded-pill bg-signal" aria-hidden />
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
            <Button variant="accent" size="sm" onClick={() => handleAdvisorOpen(true)}>
              <Sparkles className="size-3.5" />
              <span>Ask AI</span>
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : !view ? (
        <div role="status" aria-label="Loading overview" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[132px]" />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <Skeleton className="h-[340px]" />
            <Skeleton className="h-[340px]" />
          </div>
        </div>
      ) : (
        <div
          aria-busy={loading}
          className={loading ? "space-y-8 opacity-60 transition-opacity" : "space-y-8 transition-opacity"}
        >
          {/* KPI strip: Net Worth carries Sandclock's 1px Signal Mint live border */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              label="Net Worth"
              valueMinor={view.data.kpis.net_worth_minor}
              currency={currency}
              highlight
              href={`/accounts${suffix}`}
              note={`Assets ${formatCompactMoney(view.data.kpis.total_assets_minor, currency)} - Debt ${formatCompactMoney(view.data.kpis.total_liabilities_minor, currency)}`}
            />
            <KpiCard
              label="Total Inflow"
              valueMinor={view.data.kpis.inflow_minor}
              prevMinor={view.data.kpis.prev.inflow_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-signal)"
              compare={prevPhrase(view.range)}
            />
            <KpiCard
              label="True Spend"
              valueMinor={view.data.kpis.true_spend_minor}
              prevMinor={view.data.kpis.prev.true_spend_minor}
              dir="upBad"
              currency={currency}
              dotColor="var(--color-crit)"
              compare={prevPhrase(view.range)}
              href={`/transactions${suffix}`}
              note={
                view.data.kpis.refunds_minor > 0
                  ? `Net of ${formatCompactMoney(view.data.kpis.refunds_minor, currency)} refunds`
                  : "Excludes paired transfers"
              }
            />
            <KpiCard
              label="Net Savings"
              valueMinor={view.data.kpis.net_savings_minor}
              prevMinor={view.data.kpis.prev.net_savings_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-lime)"
              note={`Savings rate: ${view.data.kpis.savings_rate_pct}%`}
            />
            <KpiCard
              label="Investments Added"
              valueMinor={view.data.kpis.investments_minor}
              prevMinor={view.data.kpis.prev.investments_minor}
              dir="upGood"
              currency={currency}
              dotColor="var(--color-moss-70)"
              compare={prevPhrase(view.range)}
              note={`ATM cash: ${formatCompactMoney(view.data.kpis.cash_withdrawals_minor, currency)}`}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <Card
              eyebrow="Cash Flow Oscilloscope"
              title={`Cash flow (${view.data.range.bucket})`}
              subtitle="Inflow vs true spend and wealth allocations"
              action={<span className="mono text-[11px] text-ash">{rangeLabel(view.range)}</span>}
            >
              <Suspense fallback={<Skeleton className="h-64" />}>
                <CashFlowChart trend={view.data.trend} currency={currency} />
              </Suspense>
            </Card>

            <Card
              eyebrow="Category Allocation"
              title="Spend by category"
              subtitle="Excluding internal self-transfers"
            >
              <Suspense fallback={<Skeleton className="h-44" />}>
                <CategoryDonut categories={view.data.categories} currency={currency} />
              </Suspense>
            </Card>
          </div>

          {/* Full-width calendar cadence matrix spanning the entire selected date range */}
          <Card
            eyebrow="Cadence Matrix"
            title="Daily spend heatmap"
            subtitle={`Full daily spend matrix from ${view.data.range.from} to ${view.data.range.to}`}
            action={<span className="mono text-[11px] text-ash">{rangeLabel(view.range)}</span>}
          >
            <SpendHeatmap
              cells={view.data.heatmap}
              fromDate={view.data.range.from}
              toDate={view.data.range.to}
              currency={currency}
            />
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card
              eyebrow="Counterparties"
              title="Top merchants"
              subtitle={rangeLabel(view.range)}
            >
              {view.data.top_merchants.length === 0 ? (
                <p className="py-8 text-center text-xs text-t3">No merchant activity in range.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {view.data.top_merchants.slice(0, 6).map((m) => (
                    <li
                      key={m.merchant}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-t1">{m.merchant}</div>
                        <div className="mono text-[11px] text-t3">
                          {m.category} · {m.count} txns
                        </div>
                      </div>
                      <span className="mono shrink-0 font-medium text-crit">
                        -{formatMoney(m.amount_minor, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              eyebrow="Fixed Outflows"
              title="Recurring commitments"
              subtitle={`${view.data.recurring_summary.active_count} active series`}
              action={
                <Link
                  to={`/recurring${suffix}`}
                  className="t-ui rounded-pill border border-circuit px-2.5 py-1 text-[11px] font-medium text-fern hover:border-signal hover:text-t1"
                >
                  View all
                </Link>
              }
            >
              <div className="mb-4 rounded-input border border-circuit bg-ground px-3.5 py-3">
                <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ash">
                  Estimated monthly fixed outflow
                </div>
                <div className="display mt-1 text-xl font-medium text-crit tabular-nums">
                  {formatMoney(view.data.recurring_summary.monthly_commitment_minor, currency)}
                </div>
              </div>
              <ul className="divide-y divide-line">
                {view.data.recurring_summary.upcoming.slice(0, 4).map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-t1">{r.merchant_clean}</div>
                      <div className="mono text-[11px] text-t3">
                        {r.cadence} · next {r.next_expected_date || "TBD"}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {r.price_changed && <Badge tone="ember">Changed</Badge>}
                      <span className="mono font-medium text-crit">
                        -{formatCompactMoney(r.typical_amount_minor, currency)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {advisorMounted && (
        <Suspense fallback={null}>
          <AdvisorDrawer open={advisorOpen} onOpenChange={handleAdvisorOpen} range={range} />
        </Suspense>
      )}
    </div>
  );
}
