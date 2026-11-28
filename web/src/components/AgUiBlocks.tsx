import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { colorVar, formatCompactMoney, formatMoney } from "../lib/format";
import { Badge } from "./kit";

export type AgUiBlock =
  | {
      kind: "kpi_grid";
      title: string;
      items: { label: string; value: string; sub?: string; tone?: "highlight" | "positive" | "negative" }[];
    }
  | {
      kind: "category_bars";
      title: string;
      subtitle?: string;
      items: {
        name: string;
        amount_minor: number;
        formatted: string;
        pct: number;
        count: number;
        color_token: string;
      }[];
    }
  | {
      kind: "monthly_chart";
      title: string;
      subtitle?: string;
      points: { month: string; inflow_minor: number; spend_minor: number; net_minor: number }[];
    }
  | {
      kind: "transactions_table";
      title: string;
      subtitle?: string;
      rows: {
        date: string;
        merchant: string;
        category: string;
        account: string;
        direction: string;
        amount: string;
      }[];
    }
  | {
      kind: "accounts_grid";
      title: string;
      net_worth: string;
      accounts: {
        id: number;
        name: string;
        kind: string;
        institution: string;
        is_liability: boolean;
        balance: string;
      }[];
    }
  | {
      kind: "recurring_list";
      title: string;
      subtitle?: string;
      items: {
        merchant: string;
        category: string;
        direction: string;
        cadence: string;
        typical_amount: string;
        price_changed: boolean;
      }[];
    };

function MonthlyBarTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const map = new Map(payload.map((p) => [p.dataKey, Number(p.value ?? 0)]));
  return (
    <div className="rounded-input border border-circuit bg-ground px-3 py-2 text-[11px] shadow-[var(--shadow-pop)]">
      <div className="mono mb-1 text-moss-70">{label}</div>
      <div className="mono flex items-center justify-between gap-4">
        <span className="text-t2">Inflow</span>
        <span className="font-medium text-signal">{formatMoney(map.get("inflow_minor") ?? 0)}</span>
      </div>
      <div className="mono flex items-center justify-between gap-4">
        <span className="text-t2">Spend</span>
        <span className="font-medium text-crit">{formatMoney(map.get("spend_minor") ?? 0)}</span>
      </div>
    </div>
  );
}

export default function AgUiBlocks({ blocks }: { blocks: AgUiBlock[] }) {
  if (!blocks.length) return null;

  return (
    <div className="space-y-3">
      {blocks.map((block, idx) => {
        if (block.kind === "kpi_grid") {
          return (
            <div key={`kpi-${idx}`} className="rounded-card border border-circuit bg-card p-3.5">
              <div className="mono mb-2.5 text-[10px] uppercase tracking-[0.06em] text-moss-70">
                {block.title}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {block.items.map((item) => (
                  <div
                    key={item.label}
                    className={`rounded-input border bg-abyss px-3 py-2.5 ${
                      item.tone === "highlight" ? "border-signal" : "border-line"
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-[0.05em] text-ash">{item.label}</div>
                    <div
                      className={`display mt-1 text-base font-medium tabular-nums ${
                        item.tone === "positive"
                          ? "text-signal"
                          : item.tone === "negative"
                            ? "text-crit"
                            : "text-chalk"
                      }`}
                    >
                      {item.value}
                    </div>
                    {item.sub && <div className="mono mt-0.5 text-[10px] text-t3">{item.sub}</div>}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.kind === "category_bars") {
          const maxPct = Math.max(...block.items.map((i) => i.pct), 1);
          return (
            <div key={`cat-${idx}`} className="rounded-card border border-line bg-card p-3.5">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <span className="display text-xs font-medium text-t1">{block.title}</span>
                {block.subtitle && <span className="mono text-[10px] text-t3">{block.subtitle}</span>}
              </div>
              <div className="space-y-2.5">
                {block.items.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate text-t1">
                        {item.name} <span className="mono text-[10px] text-t3">({item.count})</span>
                      </span>
                      <span className="mono shrink-0">
                        <span className="font-medium text-crit">{item.formatted}</span>
                        <span className="ml-1.5 text-t3">{item.pct}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-pill bg-ground">
                      <div
                        className="h-full rounded-pill transition-[width] duration-300"
                        style={{
                          width: `${Math.max(4, Math.round((item.pct / maxPct) * 100))}%`,
                          background: colorVar(item.color_token),
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.kind === "monthly_chart") {
          return (
            <div key={`mo-${idx}`} className="rounded-card border border-line bg-card p-3.5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="display text-xs font-medium text-t1">{block.title}</span>
                {block.subtitle && <span className="mono text-[10px] text-t3">{block.subtitle}</span>}
              </div>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={block.points} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "var(--color-ash)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: "var(--color-line)" }}
                      tickLine={false}
                      tickFormatter={(v) => String(v).slice(2)}
                    />
                    <YAxis
                      tick={{ fill: "var(--color-ash)", fontSize: 10, fontFamily: "var(--font-mono)" }}
                      axisLine={false}
                      tickLine={false}
                      width={50}
                      tickFormatter={(v) => formatCompactMoney(Number(v))}
                    />
                    <Tooltip
                      wrapperStyle={{ zIndex: 30, outline: "none" }}
                      content={<MonthlyBarTooltip />}
                    />
                    <Bar dataKey="inflow_minor" fill="var(--color-signal)" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="spend_minor" fill="var(--color-crit)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        }

        if (block.kind === "transactions_table") {
          return (
            <div key={`tx-${idx}`} className="rounded-card border border-line bg-card p-3.5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="display text-xs font-medium text-t1">{block.title}</span>
                {block.subtitle && <span className="mono text-[10px] text-t3">{block.subtitle}</span>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-divider text-[10px] uppercase tracking-[0.05em] text-ash">
                    <tr>
                      <th className="py-1.5 pr-2 font-medium">Date</th>
                      <th className="py-1.5 pr-2 font-medium">Merchant</th>
                      <th className="py-1.5 pr-2 font-medium">Category</th>
                      <th className="py-1.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {block.rows.map((r, rIdx) => (
                      <tr key={`${r.date}-${r.merchant}-${rIdx}`}>
                        <td className="mono py-2 pr-2 whitespace-nowrap text-t3">{r.date}</td>
                        <td className="max-w-[140px] truncate py-2 pr-2 font-medium text-t1">
                          {r.merchant}
                        </td>
                        <td className="py-2 pr-2 text-ash">{r.category}</td>
                        <td
                          className={`mono py-2 text-right font-medium whitespace-nowrap ${
                            r.direction === "credit" ? "text-signal" : "text-crit"
                          }`}
                        >
                          {r.direction === "credit" ? "+" : "-"}
                          {r.amount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        if (block.kind === "accounts_grid") {
          return (
            <div key={`ac-${idx}`} className="rounded-card border border-circuit bg-card p-3.5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="display text-xs font-medium text-t1">{block.title}</span>
                <span className="mono text-xs font-medium text-signal">NW {block.net_worth}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {block.accounts.map((a) => (
                  <div key={a.id} className="rounded-input border border-line bg-abyss px-3 py-2">
                    <div className="truncate text-[11px] font-medium text-t1">{a.name}</div>
                    <div className="mono text-[10px] text-t3">{a.kind.replace("_", " ")}</div>
                    <div
                      className={`mono mt-1 text-xs font-medium ${
                        a.is_liability ? "text-crit" : "text-chalk"
                      }`}
                    >
                      {a.balance}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (block.kind === "recurring_list") {
          return (
            <div key={`rec-${idx}`} className="rounded-card border border-line bg-card p-3.5">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <span className="display text-xs font-medium text-t1">{block.title}</span>
                {block.subtitle && <span className="mono text-[10px] text-t3">{block.subtitle}</span>}
              </div>
              <ul className="divide-y divide-line">
                {block.items.map((r, rIdx) => (
                  <li key={`${r.merchant}-${rIdx}`} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-t1">{r.merchant}</span>
                        <Badge tone="info">{r.cadence}</Badge>
                        {r.price_changed && <Badge tone="ember">Changed</Badge>}
                      </div>
                      <div className="mono text-[10px] text-t3">{r.category}</div>
                    </div>
                    <span
                      className={`mono shrink-0 font-medium ${
                        r.direction === "credit" ? "text-signal" : "text-crit"
                      }`}
                    >
                      {r.direction === "credit" ? "+" : "-"}
                      {r.typical_amount}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
