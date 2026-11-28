import { CalendarDays, ChevronLeft, ChevronRight, List } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "../app/session";
import KpiCard from "../components/KpiCard";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../components/kit";
import { api } from "../lib/api";
import { formatCompactMoney, formatMoney } from "../lib/format";
import type { RecurringItem } from "../lib/types";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function dueDayForMonth(item: RecurringItem, year: number, monthIdx: number): number | null {
  const anchorStr = item.next_expected_date || item.last_seen_date;
  if (!anchorStr) return null;
  const parts = anchorStr.split("-").map(Number);
  if (parts.length < 3 || Number.isNaN(parts[0])) return null;
  const [, anchorMonth, anchorDay] = parts;
  const daysInTarget = new Date(year, monthIdx + 1, 0).getDate();

  if (item.cadence === "yearly") {
    if (anchorMonth - 1 !== monthIdx) return null;
    return Math.min(anchorDay, daysInTarget);
  }
  if (item.cadence === "quarterly") {
    const diff = ((monthIdx - (anchorMonth - 1)) % 3 + 3) % 3;
    if (diff !== 0) return null;
    return Math.min(anchorDay, daysInTarget);
  }
  // Monthly (or bi-weekly fallback)
  return Math.min(anchorDay, daysInTarget);
}

export default function RecurringPage() {
  const { me } = useSession();
  const [monthly, setMonthly] = useState(0);
  const [items, setItems] = useState<RecurringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");

  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());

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

  const calendarGrid = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const byDay = new Map<number, RecurringItem[]>();

    for (const item of items) {
      const d = dueDayForMonth(item, calYear, calMonth);
      if (d !== null) {
        const list = byDay.get(d) ?? [];
        list.push(item);
        byDay.set(d, list);
      }
    }

    const cells: { day: number | null; bills: RecurringItem[] }[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, bills: [] });
    for (let d = 1; d <= totalDays; d++) cells.push({ day: d, bills: byDay.get(d) ?? [] });
    while (cells.length % 7 !== 0) cells.push({ day: null, bills: [] });

    let monthOut = 0;
    let monthIn = 0;
    for (const list of byDay.values()) {
      for (const b of list) {
        if (b.direction === "credit") monthIn += b.typical_amount_minor;
        else monthOut += b.typical_amount_minor;
      }
    }

    return { cells, byDay, monthOut, monthIn };
  }, [items, calYear, calMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
    setSelectedDay(null);
  };

  const isCurrentMonth = calYear === today.getFullYear() && calMonth === today.getMonth();
  const activeDayBills = selectedDay ? calendarGrid.byDay.get(selectedDay) ?? [] : [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Commitment Monitor · Bills Calendar"
        title="Recurring & Bills Calendar"
        subtitle="Auto-detected subscriptions, EMIs, SIPs, utilities, and payroll plotted on a monthly schedule"
        actions={
          <div className="inline-flex rounded-button border border-circuit bg-ground p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`t-ui inline-flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium ${
                viewMode === "calendar" ? "bg-signal text-on-signal" : "text-t2 hover:text-t1"
              }`}
            >
              <CalendarDays className="size-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`t-ui inline-flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium ${
                viewMode === "list" ? "bg-signal text-on-signal" : "text-t2 hover:text-t1"
              }`}
            >
              <List className="size-3.5" />
              <span>List</span>
            </button>
          </div>
        }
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

          {items.length === 0 ? (
            <Card eyebrow="Schedule" title="Detected Recurring Series">
              <EmptyState
                title="No recurring patterns yet"
                body="Upload at least 2 months of bank statements so the reconciler can detect recurring subscriptions, EMIs, and payroll."
              />
            </Card>
          ) : viewMode === "calendar" ? (
            <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
              <Card
                eyebrow="Monthly Bills Schedule"
                title={`${MONTH_NAMES[calMonth]} ${calYear}`}
                subtitle={`Scheduled outflows ${formatCompactMoney(calendarGrid.monthOut, currency)} · expected inflows ${formatCompactMoney(calendarGrid.monthIn, currency)}`}
                action={
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => shiftMonth(-1)}>
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCalYear(today.getFullYear());
                        setCalMonth(today.getMonth());
                        setSelectedDay(today.getDate());
                      }}
                    >
                      Today
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => shiftMonth(1)}>
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                }
              >
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {WEEKDAYS.map((w) => (
                    <div
                      key={w}
                      className="mono py-1.5 text-[10px] uppercase tracking-[0.06em] text-ash"
                    >
                      {w}
                    </div>
                  ))}
                  {calendarGrid.cells.map((cell, idx) => {
                    if (cell.day === null) {
                      return <div key={`empty-${idx}`} className="min-h-[82px] rounded-input bg-void/40" />;
                    }
                    const isToday = isCurrentMonth && cell.day === today.getDate();
                    const isSelected = selectedDay === cell.day;
                    return (
                      <button
                        key={`d-${cell.day}`}
                        type="button"
                        onClick={() => setSelectedDay(cell.day)}
                        className={`t-ui flex min-h-[82px] cursor-pointer flex-col items-stretch rounded-input border p-1.5 text-left ${
                          isSelected
                            ? "border-signal bg-raise"
                            : isToday
                              ? "border-lime/60 bg-abyss"
                              : "border-line bg-abyss/80 hover:border-circuit"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`mono text-[11px] ${
                              isToday ? "font-semibold text-signal" : "text-t2"
                            }`}
                          >
                            {cell.day}
                          </span>
                          {cell.bills.length > 0 && (
                            <span className="mono text-[9px] text-t3">{cell.bills.length}</span>
                          )}
                        </div>
                        <div className="mt-1 space-y-1 overflow-hidden">
                          {cell.bills.slice(0, 2).map((b) => (
                            <div
                              key={b.id}
                              title={`${b.merchant_clean}: ${formatMoney(b.typical_amount_minor, currency)}`}
                              className={`truncate rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium ${
                                b.direction === "credit"
                                  ? "bg-signal/15 text-signal"
                                  : "bg-crit/15 text-crit"
                              }`}
                            >
                              {b.merchant_clean}
                            </div>
                          ))}
                          {cell.bills.length > 2 && (
                            <div className="mono px-1 text-[9px] text-ash">
                              +{cell.bills.length - 2} more
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card
                eyebrow="Day Inspector"
                title={
                  selectedDay
                    ? `${MONTH_NAMES[calMonth].slice(0, 3)} ${selectedDay}, ${calYear}`
                    : "Select a day"
                }
                subtitle="Bills & inflows scheduled on this date"
              >
                {activeDayBills.length === 0 ? (
                  <p className="py-6 text-xs text-t3">
                    No recurring bills or income scheduled for this date. Click any highlighted date
                    on the calendar to inspect its commitments.
                  </p>
                ) : (
                  <div className="divide-y divide-line">
                    {activeDayBills.map((b) => (
                      <div key={b.id} className="space-y-1 py-3 first:pt-0 last:pb-0 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-t1">{b.merchant_clean}</span>
                          <span
                            className={`mono font-medium ${
                              b.direction === "credit" ? "text-signal" : "text-crit"
                            }`}
                          >
                            {b.direction === "credit" ? "+" : "-"}
                            {formatMoney(b.typical_amount_minor, currency)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={b.direction === "credit" ? "mint" : "info"}>{b.cadence}</Badge>
                          {b.price_changed && <Badge tone="ember">Price changed</Badge>}
                        </div>
                        <div className="mono text-[10px] text-t3">{b.category_name}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          ) : (
            <Card eyebrow="Schedule" title="Detected Recurring Series">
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
            </Card>
          )}
        </>
      )}
    </div>
  );
}
