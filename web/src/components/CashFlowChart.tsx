import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactMoney, formatMoney } from "../lib/format";
import type { OverviewData } from "../lib/types";

function CashFlowTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number }[];
  label?: string;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  const rows = [
    {
      key: "inflow_minor",
      label: "Inflow",
      dot: "var(--color-signal)",
      textClass: "text-signal",
    },
    {
      key: "outflow_minor",
      label: "True Spend",
      dot: "var(--color-crit)",
      textClass: "text-crit",
    },
    {
      key: "investment_minor",
      label: "Investments",
      dot: "var(--color-moss-70)",
      textClass: "text-moss-80",
    },
  ];
  const byKey = new Map(payload.map((p) => [p.dataKey, Number(p.value ?? 0)]));

  return (
    <div className="rounded-input border border-circuit bg-ground px-3.5 py-2.5 text-xs shadow-[var(--shadow-pop)]">
      <div className="mono mb-1.5 text-[11px] uppercase tracking-[0.06em] text-moss-70">{label}</div>
      <div className="space-y-1">
        {rows.map((r) => {
          if (!byKey.has(r.key)) return null;
          return (
            <div key={r.key} className="mono flex items-center justify-between gap-4 text-[11px]">
              <span className="flex items-center gap-1.5 text-t2">
                <span className="size-2 rounded-pill" style={{ background: r.dot }} />
                {r.label}
              </span>
              <span className={`font-medium ${r.textClass}`}>
                {formatMoney(byKey.get(r.key) ?? 0, currency)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CashFlowChart({
  trend,
  currency = "INR",
}: {
  trend: OverviewData["trend"];
  currency?: string;
}) {
  if (!trend.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-t3">
        No transactions in this period yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="mintlineInflow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-signal)" stopOpacity={0.28} />
              <stop offset="95%" stopColor="var(--color-signal)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="mintlineOutflow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-crit)" stopOpacity={0.22} />
              <stop offset="95%" stopColor="var(--color-crit)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="bucket"
            tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={{ stroke: "var(--color-line)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
            width={64}
          />
          <Tooltip
            wrapperStyle={{ zIndex: 30, outline: "none" }}
            content={<CashFlowTooltip currency={currency} />}
          />
          <Area
            type="monotone"
            dataKey="inflow_minor"
            stroke="var(--color-signal)"
            strokeWidth={2}
            fill="url(#mintlineInflow)"
          />
          <Area
            type="monotone"
            dataKey="outflow_minor"
            stroke="var(--color-crit)"
            strokeWidth={1.75}
            fill="url(#mintlineOutflow)"
          />
          <Area
            type="monotone"
            dataKey="investment_minor"
            stroke="var(--color-moss-70)"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            fillOpacity={0}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
