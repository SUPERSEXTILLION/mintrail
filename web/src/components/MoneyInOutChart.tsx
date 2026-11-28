import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactMoney, formatMoney } from "../lib/format";
import type { MoneyInOutPoint } from "../lib/types";

function InOutTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { payload?: MoneyInOutPoint }[];
  label?: string;
  currency: string;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-input border border-circuit bg-ground px-3.5 py-2.5 text-xs shadow-[var(--shadow-pop)]">
      <div className="mono mb-1.5 text-[11px] text-moss-70">{label}</div>
      <div className="space-y-1 mono text-[11px]">
        <div className="flex items-center justify-between gap-6">
          <span className="text-t2">Money In</span>
          <span className="font-medium text-signal">+{formatMoney(pt.inflow_minor, currency)}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-t2">Money Out</span>
          <span className="font-medium text-crit">-{formatMoney(pt.outflow_minor, currency)}</span>
        </div>
        <div className="flex items-center justify-between gap-6 border-t border-divider pt-1">
          <span className="text-t1">Net Savings</span>
          <span className={pt.net_minor >= 0 ? "font-medium text-chalk" : "font-medium text-crit"}>
            {pt.net_minor >= 0 ? "+" : ""}
            {formatMoney(pt.net_minor, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-t3">Savings Rate</span>
          <span className="text-lime">{pt.savings_rate_pct}%</span>
        </div>
      </div>
    </div>
  );
}

export default function MoneyInOutChart({
  data,
  currency = "INR",
}: {
  data: MoneyInOutPoint[];
  currency?: string;
}) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-t3">
        No monthly inflow/outflow data in this date range yet.
      </div>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    outflow_neg: -Math.abs(d.outflow_minor),
  }));

  return (
    <div className="h-[290px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          stackOffset="sign"
          margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
        >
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
            tickFormatter={(v) => {
              const num = Number(v);
              return `${num < 0 ? "-" : ""}${formatCompactMoney(Math.abs(num), currency)}`;
            }}
          />
          <ReferenceLine y={0} stroke="var(--color-circuit)" strokeWidth={1.2} />
          <Tooltip
            wrapperStyle={{ zIndex: 30, outline: "none" }}
            content={<InOutTooltip currency={currency} />}
          />
          <Bar
            dataKey="inflow_minor"
            stackId="flow"
            fill="var(--color-signal)"
            radius={[4, 4, 0, 0]}
            maxBarSize={32}
          />
          <Bar
            dataKey="outflow_neg"
            stackId="flow"
            fill="var(--color-crit)"
            radius={[0, 0, 4, 4]}
            maxBarSize={32}
          />
          <Line
            type="monotone"
            dataKey="net_minor"
            stroke="var(--color-chalk)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--color-chalk)", stroke: "var(--color-ground)", strokeWidth: 1.5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
