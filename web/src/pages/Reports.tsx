import { Download, Printer } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useSession } from "../app/session";
import CashflowSankey from "../components/CashflowSankey";
import KpiCard from "../components/KpiCard";
import RangePicker, { useUrlRange } from "../components/RangePicker";
import { Badge, Button, Card, ErrorState, PageHeader, Skeleton } from "../components/kit";
import { api } from "../lib/api";
import { colorVar, formatCompactMoney, formatMoney } from "../lib/format";
import { rangeToQuery } from "../lib/range";
import type { ReportsSummaryData } from "../lib/types";

const NetWorthChart = lazy(() => import("../components/NetWorthChart"));
const MoneyInOutChart = lazy(() => import("../components/MoneyInOutChart"));

export default function ReportsPage() {
  const { me } = useSession();
  const [range, setRange] = useUrlRange();
  const [data, setData] = useState<ReportsSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency = me?.default_currency || "INR";
  const rangeQuery = rangeToQuery(range);

  const load = async (q: string = rangeQuery) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<ReportsSummaryData>(`/api/v1/reports/summary?${q}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load financial reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(rangeQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeQuery]);

  const csvUrl = `/api/v1/reports/financial-statement.csv?${rangeQuery}`;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Executive Telemetry · Statements & Flows"
        title="Financial Reports"
        subtitle="Cashflow Sankey, historical net worth trajectory, monthly money in/out, P&L, and balance sheet"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RangePicker range={range} onChange={setRange} />
            <a
              href={csvUrl}
              className="t-ui inline-flex h-8 items-center gap-1.5 rounded-button border border-circuit bg-ground px-3 text-xs font-medium text-t1 hover:border-t1 hover:bg-raise"
            >
              <Download className="size-3.5" />
              <span>CSV</span>
            </a>
            <Button variant="ghost" size="sm" onClick={() => window.print()}>
              <Printer className="size-3.5" />
              <span>Print / PDF</span>
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState message={error} retry={() => void load()} />
      ) : loading && !data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-[440px]" />
          <div className="grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-80" />
            <Skeleton className="h-80" />
          </div>
        </div>
      ) : (
        data && (
          <div className={loading ? "space-y-8 opacity-65 transition-opacity" : "space-y-8"}>
            {/* Executive Summary KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Net Worth"
                valueMinor={data.net_worth.current_minor}
                currency={currency}
                highlight
                note={`${data.net_worth.change_minor >= 0 ? "+" : ""}${formatCompactMoney(data.net_worth.change_minor, currency)} (${data.net_worth.change_pct >= 0 ? "+" : ""}${data.net_worth.change_pct}%) in window`}
              />
              <KpiCard
                label="Total Money In"
                valueMinor={data.income_statement.inflow_minor}
                currency={currency}
                dotColor="var(--color-signal)"
                note={`${data.income_statement.income_rows.length} income sources`}
              />
              <KpiCard
                label="Total Money Out"
                valueMinor={data.income_statement.true_spend_minor}
                currency={currency}
                dotColor="var(--color-crit)"
                note={`${data.income_statement.expense_rows.length} spend categories`}
              />
              <KpiCard
                label="Net Savings & Rate"
                valueMinor={data.income_statement.net_savings_minor}
                currency={currency}
                dotColor="var(--color-lime)"
                note={`${data.income_statement.savings_rate_pct}% savings rate · ${formatCompactMoney(data.income_statement.investments_minor, currency)} invested`}
              />
            </div>

            {/* Cashflow Sankey (Sure.am-inspired 4-column interactive flow) */}
            <Card
              eyebrow="Cashflow Allocation"
              title="Cashflow Sankey"
              subtitle={`Tracing every ${currency} from income sources through categories, investments, surplus, and top payees (${data.range.from} to ${data.range.to})`}
              action={
                <Badge tone={data.sankey.net_savings_minor >= 0 ? "mint" : "crit"}>
                  {data.income_statement.savings_rate_pct}% retained
                </Badge>
              }
            >
              <CashflowSankey data={data.sankey} currency={currency} />
            </Card>

            {/* Net Worth Trajectory + Money In / Money Out */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card
                eyebrow="Wealth Trajectory"
                title="Net Worth History"
                subtitle="Assets, debts, and net worth evolution over time"
                action={
                  <Badge tone={data.net_worth.change_minor >= 0 ? "mint" : "crit"}>
                    {data.net_worth.change_minor >= 0 ? "+" : ""}
                    {data.net_worth.change_pct}%
                  </Badge>
                }
              >
                <Suspense fallback={<Skeleton className="h-[290px]" />}>
                  <NetWorthChart data={data.net_worth.series} currency={currency} />
                </Suspense>
              </Card>

              <Card
                eyebrow="Monthly Cash Velocity"
                title="Money In vs Money Out"
                subtitle="Monthly inflow (above zero), outflow (below zero), and net cashline"
              >
                <Suspense fallback={<Skeleton className="h-[290px]" />}>
                  <MoneyInOutChart data={data.money_in_out} currency={currency} />
                </Suspense>
              </Card>
            </div>

            {/* Executive Statements: Income Statement (P&L) & Balance Sheet */}
            <div className="grid gap-5 lg:grid-cols-2">
              <Card
                eyebrow="Statement of Cash Flows"
                title="Income Statement (P&L)"
                subtitle={`${data.range.from} to ${data.range.to}`}
              >
                <div className="space-y-5 text-xs">
                  <div>
                    <div className="mono mb-2 flex items-center justify-between border-b border-divider pb-1.5 text-[10px] uppercase tracking-[0.06em] text-signal">
                      <span>Income Sources</span>
                      <span>{formatMoney(data.income_statement.inflow_minor, currency)}</span>
                    </div>
                    {data.income_statement.income_rows.length === 0 ? (
                      <p className="py-2 text-t3">No inflows recorded in this period.</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {data.income_statement.income_rows.map((r) => (
                          <li key={r.name} className="flex items-center justify-between py-2">
                            <span className="text-t1">{r.name}</span>
                            <span className="mono text-signal">+{formatMoney(r.amount_minor, currency)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <div className="mono mb-2 flex items-center justify-between border-b border-divider pb-1.5 text-[10px] uppercase tracking-[0.06em] text-crit">
                      <span>Expense Categories</span>
                      <span>{formatMoney(data.income_statement.true_spend_minor, currency)}</span>
                    </div>
                    {data.income_statement.expense_rows.length === 0 ? (
                      <p className="py-2 text-t3">No expenses recorded in this period.</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {data.income_statement.expense_rows.slice(0, 10).map((r) => (
                          <li key={r.name} className="flex items-center justify-between py-2">
                            <span className="flex items-center gap-2 text-t1">
                              <span
                                className="size-2 rounded-pill"
                                style={{ background: colorVar(r.color_token) }}
                              />
                              <span>{r.name}</span>
                            </span>
                            <span className="mono text-crit">-{formatMoney(r.amount_minor, currency)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-input border border-circuit bg-abyss px-3.5 py-2.5">
                    <span className="font-medium text-chalk">Net Surplus (Before Investments)</span>
                    <span
                      className={`mono text-sm font-medium ${
                        data.income_statement.net_savings_minor >= 0 ? "text-signal" : "text-crit"
                      }`}
                    >
                      {data.income_statement.net_savings_minor >= 0 ? "+" : ""}
                      {formatMoney(data.income_statement.net_savings_minor, currency)}
                    </span>
                  </div>
                </div>
              </Card>

              <Card
                eyebrow="Position Statement"
                title="Balance Sheet"
                subtitle="Current Assets vs Debts snapshot"
              >
                <div className="space-y-5 text-xs">
                  <div>
                    <div className="mono mb-2 flex items-center justify-between border-b border-divider pb-1.5 text-[10px] uppercase tracking-[0.06em] text-signal">
                      <span>Assets ({data.balance_sheet.assets.length})</span>
                      <span>{formatMoney(data.balance_sheet.summary.total_assets_minor, currency)}</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {data.balance_sheet.assets.slice(0, 10).map((a) => (
                        <li key={a.id} className="flex items-center justify-between py-2">
                          <span className="truncate text-t1">
                            {a.name}{" "}
                            <span className="mono text-[10px] text-t3">({a.kind.replace("_", " ")})</span>
                          </span>
                          <span className="mono shrink-0 text-chalk">
                            {formatMoney(a.current_balance_minor, a.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="mono mb-2 flex items-center justify-between border-b border-divider pb-1.5 text-[10px] uppercase tracking-[0.06em] text-crit">
                      <span>Debts &amp; Liabilities ({data.balance_sheet.liabilities.length})</span>
                      <span>{formatMoney(data.balance_sheet.summary.total_liabilities_minor, currency)}</span>
                    </div>
                    {data.balance_sheet.liabilities.length === 0 ? (
                      <p className="py-2 text-t3">Zero liabilities recorded.</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {data.balance_sheet.liabilities.map((a) => (
                          <li key={a.id} className="flex items-center justify-between py-2">
                            <span className="truncate text-t1">
                              {a.name}{" "}
                              <span className="mono text-[10px] text-t3">({a.kind.replace("_", " ")})</span>
                            </span>
                            <span className="mono shrink-0 text-crit">
                              -{formatMoney(a.current_balance_minor, a.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-input border border-signal bg-abyss px-3.5 py-2.5">
                    <span className="font-medium text-chalk">Net Worth</span>
                    <span className="display text-base font-medium text-signal tabular-nums">
                      {formatMoney(data.balance_sheet.summary.net_worth_minor, currency)}
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )
      )}
    </div>
  );
}
