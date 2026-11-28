import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { deltaTone, formatCompactMoney, formatMoney } from "../lib/format";
import { cx, RING } from "./kit";

const TONE_CLASS = {
  good: "text-signal",
  bad: "text-ember",
  flat: "text-ash",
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
  highlight = false,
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
  /** Sandclock TVL live-signal card treatment (1px Signal Mint border on Carbon surface). */
  highlight?: boolean;
}) {
  const tone = deltaTone(valueMinor, prevMinor, dir);
  const diff = prevMinor != null ? valueMinor - prevMinor : 0;
  const shown = customDisplay ?? formatCompactMoney(valueMinor, currency);
  const exactTitle = customDisplay ? undefined : formatMoney(valueMinor, currency);

  return (
    <div
      className={cx(
        "t-ui flex h-full min-w-0 flex-col justify-between rounded-card border bg-card p-5",
        highlight ? "border-signal" : "border-line hover:border-circuit",
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium uppercase tracking-[0.06em] text-ash">
            {label}
          </span>
          {highlight ? (
            <span className="size-2 shrink-0 rounded-pill bg-signal" aria-hidden />
          ) : (
            dotColor && (
              <span
                className="size-2 shrink-0 rounded-pill"
                style={{ background: dotColor }}
                aria-hidden
              />
            )
          )}
        </div>

        <div
          title={exactTitle}
          className={cx(
            "display mt-3 mb-2 leading-[1.08] font-medium tracking-[-0.025em] tabular-nums",
            highlight ? "text-[32px] text-chalk" : "text-[28px] text-t1",
          )}
        >
          {href ? (
            <Link
              to={href}
              className={cx(
                "t-ui group -mx-1 inline-flex items-center gap-1 rounded-input px-1 hover:text-lime",
                RING,
              )}
            >
              <span>{shown}</span>
              <ChevronRight className="size-4 text-moss-70 opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          ) : (
            shown
          )}
        </div>
      </div>

      <div className="space-y-0.5">
        {prevMinor != null && (
          <div className={cx("mono text-[11px] font-medium", TONE_CLASS[tone])}>
            {diff !== 0 ? (
              <>
                <span aria-hidden>{diff > 0 ? "▲ " : "▼ "}</span>
                {formatCompactMoney(Math.abs(diff), currency)}
              </>
            ) : (
              "Flat"
            )}
            {compare && <span className="font-normal text-t3"> {compare}</span>}
          </div>
        )}
        {note && <div className="truncate text-[11px] text-t3 tabular-nums">{note}</div>}
      </div>
    </div>
  );
}
