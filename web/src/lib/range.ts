export const PRESETS = ["7d", "14d", "1M", "3M", "6M", "1Y", "FY", "All"] as const;
export type Preset = (typeof PRESETS)[number];
export type Range = { preset: Preset } | { from: string; to: string };

const RANGE_STORAGE_KEY = "mintline_overview_range";
let memoryRange: Range | null = null;

export function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadSavedRange(): Range | null {
  if (typeof window !== "undefined") {
    try {
      const storage = window.localStorage;
      const raw = storage && typeof storage.getItem === "function" ? storage.getItem(RANGE_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ preset: string; from: string; to: string }>;
        if (parsed.from && parsed.to) {
          return { from: parsed.from, to: parsed.to };
        }
        if (parsed.preset && (PRESETS as readonly string[]).includes(parsed.preset)) {
          return { preset: parsed.preset as Preset };
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return memoryRange;
}

export function saveRange(range: Range): void {
  memoryRange = range;
  if (typeof window === "undefined") return;
  try {
    const storage = window.localStorage;
    if (storage && typeof storage.setItem === "function") {
      storage.setItem(RANGE_STORAGE_KEY, JSON.stringify(range));
    }
  } catch {
    // ignore storage errors
  }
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
  return loadSavedRange() ?? { preset: "1M" };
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
