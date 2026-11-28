import { expect, it } from "vitest";
import { formatCompactMoney, formatMoney } from "./format";
import { rangeFromQuery, saveRange } from "./range";

it("formats INR paise into Indian lakh/crore grouping", () => {
  expect(formatMoney(3556000, "INR")).toBe("₹35,560.00");
  expect(formatMoney(15472400, "INR")).toBe("₹1,54,724.00");
  expect(formatMoney(-34492, "INR")).toBe("-₹344.92");
});

it("formats compact INR display figures for KPI cards", () => {
  expect(formatCompactMoney(15472400, "INR")).toBe("₹1.55L");
  expect(formatCompactMoney(1250000000, "INR")).toBe("₹1.25Cr");
  expect(formatCompactMoney(4826010, "INR")).toBe("₹48.3K");
});

it("persists selected custom date range across empty-query navigation until explicitly changed", () => {
  saveRange({ from: "2025-04-01", to: "2026-03-31" });
  expect(rangeFromQuery("")).toEqual({ from: "2025-04-01", to: "2026-03-31" });
  expect(rangeFromQuery("?range=1M")).toEqual({ preset: "1M" });
  saveRange({ preset: "1M" });
  expect(rangeFromQuery("")).toEqual({ preset: "1M" });
});
