import { useMemo, useState } from "react";
import { formatMoney } from "../lib/format";
import type { OverviewData } from "../lib/types";

type DayPoint = {
  date: string;
  amount_minor: number;
  inRange: boolean;
  monthLabel?: string;
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function toIsoUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function cellBg(amount: number, maxVal: number): string {
  if (amount <= 0) return "var(--color-ground)";
  const ratio = Math.min(1, amount / Math.max(maxVal, 1));
  if (ratio <= 0.2) return "color-mix(in srgb, var(--color-signal) 24%, var(--color-ground))";
  if (ratio <= 0.45) return "color-mix(in srgb, var(--color-signal) 46%, var(--color-ground))";
  if (ratio <= 0.72) return "color-mix(in srgb, var(--color-signal) 72%, var(--color-ground))";
  return "var(--color-lime)";
}

export default function SpendHeatmap({
  cells,
  fromDate,
  toDate,
  currency = "INR",
}: {
  cells: OverviewData["heatmap"];
  fromDate?: string;
  toDate?: string;
  currency?: string;
}) {
  const [hovered, setHovered] = useState<DayPoint | null>(null);

  const { allDays, weeks, spanDays, maxVal, activeCount } = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const c of cells) {
      byDate.set(c.date, (byDate.get(c.date) ?? 0) + c.amount_minor);
    }

    let start = fromDate ? parseIsoUtc(fromDate) : null;
    let end = toDate ? parseIsoUtc(toDate) : null;
    if (!start || !end) {
      if (cells.length > 0) {
        start = parseIsoUtc(cells[0].date);
        end = parseIsoUtc(cells[cells.length - 1].date);
      } else {
        const now = new Date();
        end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        start = new Date(end.getTime() - 29 * 86400000);
      }
    }
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }

    // Cap extreme multi-year ranges to last 540 days (~18 months) to keep matrix snappy
    const rawSpan = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
    const clampedStart = rawSpan > 540 ? new Date(end.getTime() - 539 * 86400000) : start;
    const totalDays = Math.floor((end.getTime() - clampedStart.getTime()) / 86400000) + 1;

    const daysList: DayPoint[] = [];
    let peak = 0;
    let active = 0;
    for (let i = 0; i < totalDays; i++) {
      const cur = new Date(clampedStart.getTime() + i * 86400000);
      const iso = toIsoUtc(cur);
      const amt = byDate.get(iso) ?? 0;
      if (amt > peak) peak = amt;
      if (amt > 0) active += 1;
      daysList.push({ date: iso, amount_minor: amt, inRange: true });
    }

    // Build week columns (Sunday = row 0 .. Saturday = row 6) for GitHub-style calendar matrix
    const padStart = clampedStart.getUTCDay();
    const padEnd = 6 - end.getUTCDay();
    const padded: DayPoint[] = [];
    for (let i = padStart; i > 0; i--) {
      const cur = new Date(clampedStart.getTime() - i * 86400000);
      padded.push({ date: toIsoUtc(cur), amount_minor: 0, inRange: false });
    }
    padded.push(...daysList);
    for (let i = 1; i <= padEnd; i++) {
      const cur = new Date(end.getTime() + i * 86400000);
      padded.push({ date: toIsoUtc(cur), amount_minor: 0, inRange: false });
    }

    const weekCols: { monthLabel: string; days: DayPoint[] }[] = [];
    let lastMonth = -1;
    for (let w = 0; w < padded.length; w += 7) {
      const slice = padded.slice(w, w + 7);
      const firstInRange = slice.find((d) => d.inRange);
      let monthLabel = "";
      if (firstInRange) {
        const dt = parseIsoUtc(firstInRange.date);
        const m = dt.getUTCMonth();
        if (m !== lastMonth && (dt.getUTCDate() <= 7 || weekCols.length === 0)) {
          monthLabel = MONTH_SHORT[m];
          lastMonth = m;
        }
      }
      weekCols.push({ monthLabel, days: slice });
    }

    return {
      allDays: daysList,
      weeks: weekCols,
      spanDays: totalDays,
      maxVal: peak,
      activeCount: active,
    };
  }, [cells, fromDate, toDate]);

  const isCompactMonth = spanDays <= 35;

  return (
    <div className="space-y-4">
      {isCompactMonth ? (
        <div className="space-y-2">
          <div className="mono grid grid-cols-7 gap-1.5 text-center text-[10px] uppercase tracking-[0.05em] text-t3">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: parseIsoUtc(allDays[0].date).getUTCDay() }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {allDays.map((c) => (
              <button
                key={c.date}
                type="button"
                onMouseEnter={() => setHovered(c)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(c)}
                title={`${c.date}: ${formatMoney(c.amount_minor, currency)}`}
                className="t-ui mono flex h-9 cursor-default items-center justify-center rounded-[6px] border border-line text-[11px] hover:border-chalk"
                style={{
                  background: cellBg(c.amount_minor, maxVal),
                  color:
                    c.amount_minor > 0 && c.amount_minor / Math.max(maxVal, 1) > 0.72
                      ? "var(--color-on-lime)"
                      : c.amount_minor > 0
                        ? "var(--color-chalk)"
                        : "var(--color-t3)",
                }}
              >
                {Number(c.date.slice(-2))}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex min-w-max flex-col gap-1.5">
            {/* Month header row */}
            <div className="flex items-end gap-[3px] pl-8">
              {weeks.map((w, idx) => (
                <div
                  key={`m-${idx}`}
                  className="mono w-[13px] overflow-visible text-[10px] whitespace-nowrap text-ash"
                >
                  {w.monthLabel}
                </div>
              ))}
            </div>

            {/* 7 weekday rows x N week columns */}
            <div className="flex gap-2">
              <div className="mono flex flex-col justify-between py-0.5 text-[10px] text-t3">
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Mon</span>
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Wed</span>
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Fri</span>
                <span className="h-[13px] leading-[13px]" />
              </div>

              <div className="flex gap-[3px]">
                {weeks.map((week, wIdx) => (
                  <div key={`w-${wIdx}`} className="flex flex-col gap-[3px]">
                    {week.days.map((day) =>
                      day.inRange ? (
                        <button
                          key={day.date}
                          type="button"
                          onMouseEnter={() => setHovered(day)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(day)}
                          aria-label={`${day.date}: ${formatMoney(day.amount_minor, currency)}`}
                          title={`${day.date}: ${formatMoney(day.amount_minor, currency)}`}
                          className="t-ui size-[13px] cursor-default rounded-[3px] border border-line/80 hover:border-chalk"
                          style={{ background: cellBg(day.amount_minor, maxVal) }}
                        />
                      ) : (
                        <div key={day.date} className="size-[13px] opacity-0" aria-hidden />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer readout + 5-step phosphor intensity legend */}
      <div className="mono flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3 text-[11px] text-ash">
        <div>
          {hovered ? (
            <span>
              <span className="text-t1">{hovered.date}</span>
              {" · "}
              <span className={hovered.amount_minor > 0 ? "font-medium text-crit" : "text-t3"}>
                {hovered.amount_minor > 0
                  ? `-${formatMoney(hovered.amount_minor, currency)}`
                  : "No spend"}
              </span>
            </span>
          ) : (
            <span>
              {spanDays} days · {activeCount} active spend days · Peak:{" "}
              <span className="text-t1">{formatMoney(maxVal, currency)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-t3">
          <span>Less</span>
          {[0, 0.15, 0.4, 0.7, 1].map((lvl) => (
            <span
              key={lvl}
              className="size-3 rounded-[3px] border border-line"
              style={{ background: cellBg(lvl * 100, 100) }}
              aria-hidden
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
