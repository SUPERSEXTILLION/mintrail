import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { deltaTone, formatCompactMoney, formatMoney } from "../lib/format";
import { cx, RING } from "./kit";

const TONE_CLASS = {
  good: "text-mint",
  bad: "text-ember",
  flat: "text-t3",
} as const;

export default function KpiCard({
  label,
  valueMinor,
  prevMinor = null,
  dir = "upGood",
  currency = "INR",
  compare,
  note,
  href,
  dotColor,
  customDisplay,
}: {
  label: string;
  valueMinor: number;
  prevMinor?: number | null;
  dir?: "upGood" | "upBad" | "none";
  currency?: string;
  compare?: string;
  note?: ReactNode;
  href?: string;
  dotColor?: string;
  customDisplay?: string;
}) {
  const tone = deltaTone(valueMinor, prevMinor, dir);
  const diff = prevMinor != null ? valueMinor - prevMinor : 0;
  const shown = customDisplay ?? formatCompactMoney(valueMinor, currency);
  const exactTitle = customDisplay ? undefined : formatMoney(valueMinor, currency);

  return (
    <div className="h-full min-w-0 rounded-card border border-line bg-card p-5 transition-colors hover:border-input">
      <div className="flex items-center gap-2 text-[13px] text-t2">
        {dotColor && (
          <span
            className="size-2 shrink-0 rounded-pill"
            style={{ background: dotColor }}
            aria-hidden
          />
        )}
        <span className="truncate">{label}</span>
      </div>
      <div
        title={exactTitle}
        className="display mt-2 mb-1.5 text-[30px] leading-[1.1] font-medium tracking-[-0.04em] text-t1 tabular-nums"
      >
        {href ? (
          <Link
            to={href}
            className={cx(
              "group -mx-1 inline-flex items-center gap-1 rounded-input px-1 transition-colors hover:text-iris",
              RING,
            )}
          >
            <span>{shown}</span>
            <ChevronRight className="size-4 text-t3 opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
        ) : (
          shown
        )}
      </div>
      {prevMinor != null && (
        <div className={cx("text-xs font-medium tabular-nums", TONE_CLASS[tone])}>
          {diff !== 0 ? (
            <>
              <span aria-hidden>{diff > 0 ? "▲ " : "▼ "}</span>
              {formatCompactMoney(Math.abs(diff), currency)}
            </>
          ) : (
            "No change"
          )}
          {compare && <span className="font-normal text-t3"> {compare}</span>}
        </div>
      )}
      {note && <div className="mt-0.5 truncate text-xs text-t3 tabular-nums">{note}</div>}
    </div>
  );
}
