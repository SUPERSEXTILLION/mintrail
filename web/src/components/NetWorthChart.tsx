import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactMoney, formatMoney } from "../lib/format";
import type { NetWorthPoint } from "../lib/types";

function NwTooltip({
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
  const map = new Map(payload.map((p) => [p.dataKey, Number(p.value ?? 0)]));
  const nw = map.get("net_worth_minor") ?? 0;
  const assets = map.get("assets_minor") ?? 0;
  const liab = map.get("liabilities_minor") ?? 0;

  return (
    <div className="rounded-input border border-circuit bg-ground px-3.5 py-2.5 text-xs shadow-[var(--shadow-pop)]">
      <div className="mono mb-1.5 text-[11px] text-moss-70">{label}</div>
      <div className="space-y-1 mono text-[11px]">
        <div className="flex items-center justify-between gap-6">
          <span className="text-t1">Net Worth</span>
          <span className="font-medium text-signal">{formatMoney(nw, currency)}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-t2">Total Assets</span>
          <span className="text-lime">{formatMoney(assets, currency)}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-t2">Total Debts</span>
          <span className="text-crit">{formatMoney(liab, currency)}</span>
        </div>
      </div>
    </div>
  );
}

export default function NetWorthChart({
  data,
  currency = "INR",
}: {
  data: NetWorthPoint[];
  currency?: string;
}) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-t3">
        Add accounts or valuations to plot your net worth curve.
      </div>
    );
  }

  return (
    <div className="h-[290px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="mintrailNetWorthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-signal)" stopOpacity={0.32} />
              <stop offset="95%" stopColor="var(--color-signal)" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={{ stroke: "var(--color-line)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--color-ash)", fontSize: 11, fontFamily: "var(--font-mono)" }}
            axisLine={false}
            tickLine={false}
            width={62}
            tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
          />
          <Tooltip
            wrapperStyle={{ zIndex: 30, outline: "none" }}
            content={<NwTooltip currency={currency} />}
          />
          <Area
            type="monotone"
            dataKey="net_worth_minor"
            stroke="var(--color-signal)"
            strokeWidth={2.2}
            fill="url(#mintrailNetWorthGrad)"
          />
          <Line
            type="monotone"
            dataKey="assets_minor"
            stroke="var(--color-lime)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="liabilities_minor"
            stroke="var(--color-crit)"
            strokeWidth={1.5}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
