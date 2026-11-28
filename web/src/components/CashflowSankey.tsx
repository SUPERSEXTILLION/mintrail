import { useId, useMemo, useState } from "react";
import { colorVar, formatCompactMoney, formatMoney } from "../lib/format";
import type { SankeyData } from "../lib/types";

type LayoutNode = {
  id: string;
  col: 0 | 1 | 2 | 3;
  label: string;
  amount: number;
  x: number;
  y: number;
  h: number;
  color: string;
  align: "left" | "right";
  showLabel: boolean;
  showValue: boolean;
};

type LayoutLink = {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  amount: number;
  x0: number;
  y0Top: number;
  y0Bot: number;
  x1: number;
  y1Top: number;
  y1Bot: number;
  sourceColor: string;
  targetColor: string;
};

function ribbonPath(l: LayoutLink): string {
  const dx = (l.x1 - l.x0) * 0.48;
  const c1x = l.x0 + dx;
  const c2x = l.x1 - dx;
  return [
    `M ${l.x0} ${l.y0Top}`,
    `C ${c1x} ${l.y0Top}, ${c2x} ${l.y1Top}, ${l.x1} ${l.y1Top}`,
    `L ${l.x1} ${l.y1Bot}`,
    `C ${c2x} ${l.y1Bot}, ${c1x} ${l.y0Bot}, ${l.x0} ${l.y0Bot}`,
    "Z",
  ].join(" ");
}

/**
 * Allocate vertical bar heights strictly inside `usableH` with guaranteed gap spacing.
 * Every bar gets at least `minH` px (if space allows) and remaining pixels scale proportionally.
 */
function distributeHeights(amounts: number[], usableH: number, gap: number, minH = 12): number[] {
  const n = amounts.length;
  if (n === 0) return [];
  const totalGap = Math.max(0, n - 1) * gap;
  const avail = Math.max(n * 4, usableH - totalGap);
  const effMin = Math.min(minH, avail / n);
  const extra = Math.max(0, avail - effMin * n);
  const sum = amounts.reduce((a, b) => a + b, 0) || 1;
  return amounts.map((v) => effMin + (v / sum) * extra);
}

/** Mark which nodes can render 1-line or 2-line labels without vertical overlap. */
function assignLabelVisibility(nodes: LayoutNode[]): void {
  const bySide = new Map<string, LayoutNode[]>();
  for (const n of nodes) {
    const key = `${n.col}:${n.align}`;
    const list = bySide.get(key) ?? [];
    list.push(n);
    bySide.set(key, list);
  }
  for (const group of bySide.values()) {
    group.sort((a, b) => a.y - b.y);
    let lastBottom = -999;
    for (const n of group) {
      const mid = n.y + n.h / 2;
      const top2 = mid - 13;
      const bot2 = mid + 15;
      if (top2 >= lastBottom + 4) {
        n.showLabel = true;
        n.showValue = true;
        lastBottom = bot2;
      } else if (mid - 7 >= lastBottom + 3) {
        n.showLabel = true;
        n.showValue = false;
        lastBottom = mid + 7;
      } else {
        n.showLabel = false;
        n.showValue = false;
      }
    }
  }
}

export default function CashflowSankey({
  data,
  currency = "INR",
}: {
  data: SankeyData;
  currency?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState<{ id: string; label: string; amount: number } | null>(null);

  const layout = useMemo(() => {
    const W = 1000;
    const NODE_W = 14;
    const PAD_Y = 24;
    const GAP = 12;
    const xCols: [number, number, number, number] = [20, 326, 650, 966];

    const inflows = data.inflows.filter((i) => i.amount_minor > 0);
    const totalIn = inflows.reduce((s, i) => s + i.amount_minor, 0);

    // Col 2 allocation buckets: Expense categories + Investments + Surplus
    const col2Items: { id: string; label: string; amount: number; color: string; rawCat?: string }[] = [];
    for (const c of data.categories) {
      if (c.amount_minor > 0) {
        col2Items.push({
          id: `cat:${c.name}`,
          label: c.name,
          amount: c.amount_minor,
          color: colorVar(c.color_token),
          rawCat: c.name,
        });
      }
    }
    if (data.investments_minor > 0) {
      col2Items.push({
        id: "alloc:investments",
        label: "Investments",
        amount: data.investments_minor,
        color: "var(--color-lime)",
      });
    }
    if (data.surplus_minor > 0) {
      col2Items.push({
        id: "alloc:surplus",
        label: "Surplus",
        amount: data.surplus_minor,
        color: "var(--color-signal)",
      });
    }

    const totalOut = col2Items.reduce((s, c) => s + c.amount, 0);
    const baseTotal = Math.max(totalIn, totalOut, 1);

    // Pick up to 6 sub-items ordered by their parent category order
    const catOrder = new Map(col2Items.map((c, idx) => [c.rawCat, idx]));
    const validSubs = data.sub_items
      .filter((s) => s.amount_minor > 0 && catOrder.has(s.parent))
      .sort((a, b) => (catOrder.get(a.parent) ?? 99) - (catOrder.get(b.parent) ?? 99))
      .slice(0, 6);

    const maxRows = Math.max(inflows.length, col2Items.length, validSubs.length, 4);
    const H = Math.max(460, Math.min(620, maxRows * 48 + PAD_Y * 2));
    const USABLE_H = H - PAD_Y * 2;

    const nodes: LayoutNode[] = [];
    const links: LayoutLink[] = [];

    // Col 1: Central Cash Flow spine (88% of usable height, centered)
    const spineH = USABLE_H * 0.88;
    const spineY = PAD_Y + (USABLE_H - spineH) / 2;
    const spineNode: LayoutNode = {
      id: "spine:cashflow",
      col: 1,
      label: "Cash Flow",
      amount: baseTotal,
      x: xCols[1],
      y: spineY,
      h: spineH,
      color: "var(--color-signal)",
      align: "right",
      showLabel: true,
      showValue: true,
    };
    nodes.push(spineNode);

    // Col 0: Income Sources -> Spine
    const col0H = distributeHeights(
      inflows.map((i) => i.amount_minor),
      USABLE_H * 0.9,
      GAP,
      16,
    );
    const col0Span = col0H.reduce((s, h) => s + h, 0) + Math.max(0, inflows.length - 1) * GAP;
    let y0 = PAD_Y + (USABLE_H - col0Span) / 2;
    let spineInCursor = spineY;
    const inSum = totalIn || 1;

    inflows.forEach((inc, idx) => {
      const h = col0H[idx];
      const n: LayoutNode = {
        id: `in:${inc.name}`,
        col: 0,
        label: inc.name,
        amount: inc.amount_minor,
        x: xCols[0],
        y: y0,
        h,
        color: "var(--color-signal)",
        align: "right",
        showLabel: false,
        showValue: false,
      };
      nodes.push(n);
      const linkH = (inc.amount_minor / inSum) * spineH;
      links.push({
        id: `l:${n.id}->spine`,
        sourceId: n.id,
        targetId: spineNode.id,
        label: `${inc.name} -> Cash Flow`,
        amount: inc.amount_minor,
        x0: n.x + NODE_W,
        y0Top: n.y,
        y0Bot: n.y + n.h,
        x1: spineNode.x,
        y1Top: spineInCursor,
        y1Bot: Math.min(spineY + spineH, spineInCursor + linkH),
        sourceColor: "var(--color-signal)",
        targetColor: "var(--color-signal)",
      });
      spineInCursor += linkH;
      y0 += h + GAP;
    });

    // Col 2: Spine -> Categories / Investments / Surplus
    const col2H = distributeHeights(
      col2Items.map((c) => c.amount),
      USABLE_H,
      GAP,
      16,
    );
    let y2 = PAD_Y;
    let spineOutCursor = spineY;
    const outSum = totalOut || 1;
    const col2ByCat = new Map<string, LayoutNode>();

    col2Items.forEach((item, idx) => {
      const h = col2H[idx];
      const isRightLabel = item.id === "alloc:surplus" || item.id === "alloc:investments";
      const n: LayoutNode = {
        id: item.id,
        col: 2,
        label: item.label,
        amount: item.amount,
        x: xCols[2],
        y: y2,
        h,
        color: item.color,
        align: isRightLabel ? "right" : "left",
        showLabel: false,
        showValue: false,
      };
      nodes.push(n);
      if (item.rawCat) col2ByCat.set(item.rawCat, n);

      const linkH = (item.amount / outSum) * spineH;
      links.push({
        id: `l:spine->${n.id}`,
        sourceId: spineNode.id,
        targetId: n.id,
        label: `Cash Flow -> ${item.label}`,
        amount: item.amount,
        x0: spineNode.x + NODE_W,
        y0Top: spineOutCursor,
        y0Bot: Math.min(spineY + spineH, spineOutCursor + linkH),
        x1: n.x,
        y1Top: n.y,
        y1Bot: n.y + n.h,
        sourceColor: "var(--color-signal)",
        targetColor: item.color,
      });
      spineOutCursor += linkH;
      y2 += h + GAP;
    });

    // Col 3: Sub-merchants cleanly distributed inside top 76% (aligned to expense categories, zero bottom pileup)
    if (validSubs.length > 0) {
      const subSpanMax = Math.min(USABLE_H * 0.85, Math.max(220, validSubs.length * 56));
      const col3H = distributeHeights(
        validSubs.map((s) => s.amount_minor),
        subSpanMax,
        14,
        18,
      );
      const parentOutCursor = new Map<string, number>();
      let y3 = PAD_Y;

      validSubs.forEach((sub, idx) => {
        const parent = col2ByCat.get(sub.parent)!;
        const h = col3H[idx];
        const shareRatio = Math.min(1, sub.amount_minor / Math.max(parent.amount, 1));
        const pTop = parentOutCursor.get(parent.id) ?? parent.y;
        const pLinkH = Math.max(3, shareRatio * parent.h);
        const pBot = Math.min(parent.y + parent.h, pTop + pLinkH);
        parentOutCursor.set(parent.id, pBot);

        const subNode: LayoutNode = {
          id: `sub:${idx}:${sub.name}`,
          col: 3,
          label: sub.name,
          amount: sub.amount_minor,
          x: xCols[3],
          y: y3,
          h,
          color: colorVar(sub.color_token),
          align: "left",
          showLabel: false,
          showValue: false,
        };
        nodes.push(subNode);
        links.push({
          id: `l:${parent.id}->${subNode.id}`,
          sourceId: parent.id,
          targetId: subNode.id,
          label: `${parent.label} -> ${sub.name}`,
          amount: sub.amount_minor,
          x0: parent.x + NODE_W,
          y0Top: pTop,
          y0Bot: Math.max(pTop + 2, pBot),
          x1: subNode.x,
          y1Top: subNode.y,
          y1Bot: subNode.y + subNode.h,
          sourceColor: parent.color,
          targetColor: subNode.color,
        });
        y3 += h + 14;
      });
    }

    assignLabelVisibility(nodes);
    return { W, H, NODE_W, nodes, links, baseTotal };
  }, [data]);

  if (layout.nodes.length <= 1) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-t3">
        No cashflow transactions in this date range yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Live hover telemetry strip */}
      <div className="flex min-h-[28px] flex-wrap items-center justify-between gap-2 text-xs">
        <span className="mono text-[11px] text-t3">
          Hover any stream or node to trace allocation paths
        </span>
        {hovered ? (
          <div className="mono inline-flex items-center gap-2.5 rounded-pill border border-signal/60 bg-abyss px-3 py-1 text-[11px]">
            <span className="text-t1">{hovered.label}</span>
            <span className="font-medium text-signal">{formatMoney(hovered.amount, currency)}</span>
            <span className="text-ash">
              {((hovered.amount / layout.baseTotal) * 100).toFixed(1)}%
            </span>
          </div>
        ) : (
          <div className="mono inline-flex items-center gap-3 text-[11px] text-ash">
            <span>
              Inflow{" "}
              <strong className="text-signal">
                {formatCompactMoney(data.total_inflow_minor, currency)}
              </strong>
            </span>
            <span>
              Spend{" "}
              <strong className="text-crit">
                {formatCompactMoney(data.total_spend_minor, currency)}
              </strong>
            </span>
            <span>
              Surplus{" "}
              <strong className="text-chalk">
                {formatCompactMoney(data.surplus_minor, currency)}
              </strong>
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${layout.W} ${layout.H}`}
          className="h-auto min-w-[740px] w-full select-none"
          role="img"
          aria-label="Cashflow Sankey diagram"
        >
          <defs>
            {layout.links.map((l, idx) => (
              <linearGradient
                key={l.id}
                id={`${uid}-grad-${idx}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor={l.sourceColor} stopOpacity={0.32} />
                <stop offset="100%" stopColor={l.targetColor} stopOpacity={0.26} />
              </linearGradient>
            ))}
          </defs>

          {/* Translucent curved ribbons */}
          {layout.links.map((l, idx) => {
            const isHighlighted =
              hovered &&
              (hovered.id === l.id || hovered.id === l.sourceId || hovered.id === l.targetId);
            const opacity = hovered ? (isHighlighted ? 0.92 : 0.12) : 0.62;
            return (
              <path
                key={l.id}
                d={ribbonPath(l)}
                fill={`url(#${uid}-grad-${idx})`}
                opacity={opacity}
                className="cursor-pointer transition-opacity duration-150"
                onMouseEnter={() => setHovered({ id: l.id, label: l.label, amount: l.amount })}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}

          {/* Column nodes + collision-free tabular labels */}
          {layout.nodes.map((n) => {
            const isHighlighted = hovered && hovered.id === n.id;
            const labelX = n.align === "right" ? n.x + layout.NODE_W + 10 : n.x - 10;
            const anchor = n.align === "right" ? "start" : "end";
            const midY = n.y + n.h / 2;
            const shortLabel = n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label;
            return (
              <g
                key={n.id}
                className="cursor-pointer"
                onMouseEnter={() => setHovered({ id: n.id, label: n.label, amount: n.amount })}
                onMouseLeave={() => setHovered(null)}
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={layout.NODE_W}
                  height={n.h}
                  rx={3}
                  fill={n.color}
                  opacity={hovered && !isHighlighted ? 0.6 : 1}
                />
                {n.showLabel && (
                  <>
                    <text
                      x={labelX}
                      y={n.showValue ? midY - 3 : midY + 4}
                      textAnchor={anchor}
                      fill="var(--color-t1)"
                      fontSize={12}
                      fontWeight={500}
                      fontFamily="var(--font-sans)"
                    >
                      {shortLabel}
                    </text>
                    {n.showValue && (
                      <text
                        x={labelX}
                        y={midY + 12}
                        textAnchor={anchor}
                        fill="var(--color-ash)"
                        fontSize={11}
                        fontFamily="var(--font-mono)"
                      >
                        {formatMoney(n.amount, currency)}
                      </text>
                    )}
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
