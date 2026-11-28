import { useEffect, useState } from "react";
import { useSession } from "../app/session";
import KpiCard from "../components/KpiCard";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../components/kit";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { RecurringItem } from "../lib/types";

export default function RecurringPage() {
  const { me } = useSession();
  const [monthly, setMonthly] = useState(0);
  const [items, setItems] = useState<RecurringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency = me?.default_currency || "INR";

  useEffect(() => {
    api<{ monthly_commitment_minor: number; items: RecurringItem[] }>("/api/v1/recurring")
      .then((res) => {
        setMonthly(res.monthly_commitment_minor);
        setItems(res.items);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load recurring"))
      .finally(() => setLoading(false));
  }, []);

  const outflows = items.filter((i) => i.direction === "debit");
  const inflows = items.filter((i) => i.direction === "credit");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Commitment Monitor · Auto-Detected"
        title="Recurring & Cash Flow Commitments"
        subtitle="Automatically detected subscriptions, EMIs, SIPs, utilities, and monthly payroll streams"
      />

      {error ? (
        <ErrorState message={error} />
      ) : loading ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard
              label="Monthly Fixed Commitments"
              valueMinor={monthly}
              currency={currency}
              highlight
            />
            <KpiCard
              label="Active Outflow Series"
              valueMinor={outflows.length}
              customDisplay={String(outflows.length)}
              dotColor="var(--color-lime)"
              note={`${outflows.filter((o) => o.price_changed).length} with price changes`}
            />
            <KpiCard
              label="Recurring Income Streams"
              valueMinor={inflows.reduce((s, i) => s + i.typical_amount_minor, 0)}
              currency={currency}
              dotColor="var(--color-signal)"
              note={`${inflows.length} detected`}
            />
          </div>

          <Card eyebrow="Schedule" title="Detected Recurring Series">
            {items.length === 0 ? (
              <EmptyState
                title="No recurring patterns yet"
                body="Upload at least 2 months of bank statements so the reconciler can detect recurring subscriptions, EMIs, and payroll."
              />
            ) : (
              <div className="divide-y divide-line">
                {items.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-t1">{r.merchant_clean}</span>
                        <Badge tone={r.direction === "credit" ? "mint" : "info"}>{r.cadence}</Badge>
                        {r.price_changed && <Badge tone="ember">Price changed</Badge>}
                      </div>
                      <div className="mono text-[11px] text-t3">
                        {r.category_name} · seen {r.occurrence_count}x · last {r.last_seen_date} · next{" "}
                        {r.next_expected_date || "TBD"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`display text-lg font-medium tabular-nums ${
                          r.direction === "credit" ? "text-signal" : "text-crit"
                        }`}
                      >
                        {r.direction === "credit" ? "+" : "-"}
                        {formatMoney(r.last_amount_minor, currency)}
                      </div>
                      <div className="mono text-[11px] text-t3">
                        typical {formatMoney(r.typical_amount_minor, currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
