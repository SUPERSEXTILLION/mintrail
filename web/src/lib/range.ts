export const PRESETS = ["7d", "14d", "1M", "3M", "6M", "1Y", "FY", "All"] as const;
export type Preset = (typeof PRESETS)[number];
export type Range = { preset: Preset } | { from: string; to: string };

export function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function rangeFromQuery(search: string): Range {
  const params = new URLSearchParams(search);
  const from = params.get("from");
  const to = params.get("to");
  if (from && to) return { from, to };
  const p = params.get("range");
  if (p && (PRESETS as readonly string[]).includes(p)) {
    return { preset: p as Preset };
  }
  return { preset: "1M" };
}

export function rangeToQuery(range: Range): string {
  if ("from" in range) {
    return `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
  }
  return `range=${encodeURIComponent(range.preset)}`;
}

export function rangeLabel(range: Range): string {
  if ("from" in range) return `${range.from} to ${range.to}`;
  switch (range.preset) {
    case "7d":
      return "Last 7 days";
    case "14d":
      return "Last 14 days";
    case "1M":
      return "Last 1 month";
    case "3M":
      return "Last 3 months";
    case "6M":
      return "Last 6 months";
    case "1Y":
      return "Last 1 year";
    case "FY":
      return "Financial Year";
    case "All":
      return "All Time";
  }
}

export function prevPhrase(range: Range): string {
  if ("from" in range) return "vs prior period";
  if (range.preset === "All") return "vs prior span";
  return `vs prior ${range.preset}`;
}
