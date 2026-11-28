const TOKEN_VAR: Record<string, string> = {
  lime: "var(--color-lime)",
  signal: "var(--color-signal)",
  mint: "var(--color-signal)",
  iris: "var(--color-lime)",
  moss: "var(--color-moss-70)",
  violet: "var(--color-moss-70)",
  sage: "var(--color-t2)",
  ember: "var(--color-ember)",
  med: "var(--color-med)",
  high: "var(--color-ember)",
  crit: "var(--color-crit)",
  info: "var(--color-fern)",
  chalk: "var(--color-chalk)",
};

export function colorVar(token?: string | null): string {
  if (!token) return "var(--color-signal)";
  return TOKEN_VAR[token] ?? "var(--color-signal)";
}

function groupIndian(intPart: string): string {
  if (intPart.length <= 3) return intPart;
  const lastThree = intPart.slice(-3);
  let rest = intPart.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return `${parts.join(",")},${lastThree}`;
}

export const SUPPORTED_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "SGD",
  "CAD",
  "AUD",
  "JPY",
  "CHF",
] as const;

export function currencySymbol(currency = "INR"): string {
  switch (currency.toUpperCase()) {
    case "INR":
      return "₹";
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    case "SGD":
      return "S$";
    case "CAD":
      return "C$";
    case "AUD":
      return "A$";
    default:
      return `${currency.toUpperCase()} `;
  }
}

export function formatMoney(amountMinor: number, currency = "INR"): string {
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amountMinor));
  const major = Math.floor(abs / 100);
  const minor = abs % 100;
  const sym = currencySymbol(currency);
  const intStr =
    currency.toUpperCase() === "INR"
      ? groupIndian(String(major))
      : major.toLocaleString("en-US");
  return `${sign}${sym}${intStr}.${String(minor).padStart(2, "0")}`;
}

export function formatCompactMoney(amountMinor: number, currency = "INR"): string {
  const sign = amountMinor < 0 ? "-" : "";
  const major = Math.abs(amountMinor) / 100;
  const sym = currencySymbol(currency);
  if (currency.toUpperCase() === "INR") {
    if (major >= 1_00_00_000) return `${sign}${sym}${(major / 1_00_00_000).toFixed(2)}Cr`;
    if (major >= 1_00_000) return `${sign}${sym}${(major / 1_00_000).toFixed(2)}L`;
    if (major >= 1_000) return `${sign}${sym}${(major / 1_000).toFixed(1)}K`;
    return `${sign}${sym}${major.toFixed(0)}`;
  }
  if (major >= 1_000_000) return `${sign}${sym}${(major / 1_000_000).toFixed(2)}M`;
  if (major >= 1_000) return `${sign}${sym}${(major / 1_000).toFixed(1)}K`;
  return `${sign}${sym}${major.toFixed(0)}`;
}

export function deltaTone(
  value: number | null,
  prev: number | null,
  dir: "upGood" | "upBad" | "none" = "upGood",
): "good" | "bad" | "flat" {
  if (dir === "none" || value == null || prev == null || value === prev) return "flat";
  const up = value > prev;
  return dir === "upGood" ? (up ? "good" : "bad") : up ? "bad" : "good";
}
