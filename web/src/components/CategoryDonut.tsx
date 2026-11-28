import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { colorVar, formatCompactMoney, formatMoney } from "../lib/format";
import type { OverviewData } from "../lib/types";

export default function CategoryDonut({
  categories,
  currency = "INR",
}: {
  categories: OverviewData["categories"];
  currency?: string;
}) {
  const total = categories.reduce((sum, c) => sum + c.amount_minor, 0);
  if (!categories.length || total === 0) {
    return (
      <div className="flex h-60 items-center justify-center text-xs text-t3">
        No categorized expenses in this range.
      </div>
    );
  }

  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="relative h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={categories}
              dataKey="amount_minor"
              nameKey="name"
              innerRadius={52}
              outerRadius={76}
              paddingAngle={2}
              stroke="none"
            >
              {categories.map((c, idx) => (
                <Cell key={`${c.name}-${idx}`} fill={colorVar(c.color_token)} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--color-card)",
                borderColor: "var(--color-line)",
                borderRadius: "10px",
                fontSize: "12px",
                color: "var(--color-t1)",
              }}
              formatter={(v) => [formatMoney(Number(v), currency), "Spend"]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] text-t3">Total</span>
          <span className="display text-sm font-medium text-t1 tabular-nums">
            {formatCompactMoney(total, currency)}
          </span>
        </div>
      </div>

      <ul className="space-y-2">
        {categories.slice(0, 6).map((c) => {
          const pct = Math.round((c.amount_minor / total) * 100);
          return (
            <li key={c.name} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2 shrink-0 rounded-pill"
                  style={{ background: colorVar(c.color_token) }}
                />
                <span className="truncate text-t1">{c.name}</span>
                <span className="text-t3">({c.count})</span>
              </div>
              <div className="shrink-0 tabular-nums">
                <span className="font-medium text-t1">{formatCompactMoney(c.amount_minor, currency)}</span>
                <span className="ml-1.5 text-t3">{pct}%</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
