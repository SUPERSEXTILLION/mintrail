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

export default function CashFlowChart({
  trend,
  currency = "INR",
}: {
  trend: OverviewData["trend"];
  currency?: string;
}) {
  if (!trend.length) {
    return (
      <div className="flex h-60 items-center justify-center text-xs text-t3">
        No transactions in this period yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="koshInflow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-mint)" stopOpacity={0.32} />
              <stop offset="95%" stopColor="var(--color-mint)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="koshOutflow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-ember)" stopOpacity={0.32} />
              <stop offset="95%" stopColor="var(--color-ember)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="bucket"
            tick={{ fill: "var(--color-t3)", fontSize: 11 }}
            axisLine={{ stroke: "var(--color-line)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--color-t3)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatCompactMoney(Number(v), currency)}
            width={62}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--color-card)",
              borderColor: "var(--color-line)",
              borderRadius: "10px",
              fontSize: "12px",
              color: "var(--color-t1)",
            }}
            formatter={(val, name) => [
              formatMoney(Number(val), currency),
              name === "inflow_minor"
                ? "Inflow"
                : name === "outflow_minor"
                  ? "True Spend"
                  : "Investments",
            ]}
          />
          <Area
            type="monotone"
            dataKey="inflow_minor"
            stroke="var(--color-mint)"
            strokeWidth={2}
            fill="url(#koshInflow)"
          />
          <Area
            type="monotone"
            dataKey="outflow_minor"
            stroke="var(--color-ember)"
            strokeWidth={2}
            fill="url(#koshOutflow)"
          />
          <Area
            type="monotone"
            dataKey="investment_minor"
            stroke="var(--color-violet)"
            strokeWidth={1.75}
            fillOpacity={0}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
