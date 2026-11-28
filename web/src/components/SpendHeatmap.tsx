import { formatMoney } from "../lib/format";
import type { OverviewData } from "../lib/types";

export default function SpendHeatmap({
  cells,
  currency = "INR",
}: {
  cells: OverviewData["heatmap"];
  currency?: string;
}) {
  if (!cells.length) {
    return <p className="py-8 text-center text-xs text-t3">No daily spend data yet.</p>;
  }
  const maxVal = Math.max(...cells.map((c) => c.amount_minor), 1);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1.5">
        {cells.slice(-28).map((c) => {
          const ratio = Math.min(1, c.amount_minor / maxVal);
          const intensity = Math.max(8, Math.round(ratio * 78));
          return (
            <div
              key={c.date}
              title={`${c.date}: ${formatMoney(c.amount_minor, currency)}`}
              className="t-ui mono flex aspect-square flex-col items-center justify-center rounded-[6px] border border-line text-[10px] text-t1 hover:border-signal"
              style={{
                background: `color-mix(in srgb, var(--color-signal) ${intensity}%, var(--color-ground))`,
              }}
            >
              <span>{Number(c.date.slice(-2))}</span>
            </div>
          );
        })}
      </div>
      <div className="mono flex items-center justify-between text-[11px] text-ash">
        <span>Low intensity</span>
        <span>Peak: {formatMoney(maxVal, currency)}</span>
      </div>
    </div>
  );
}
