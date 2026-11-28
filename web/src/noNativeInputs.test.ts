import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

it("uses designed Radix kit controls with zero native select, checkbox, radio, or date inputs", () => {
  const forbidden = /<select\b|<input[^>]*type=["'](?:checkbox|radio|date)["']/;
  const bad = walk(__dirname)
    .filter((f) => (f.endsWith(".tsx") || f.endsWith(".ts")) && !f.endsWith(".test.ts") && !f.endsWith(".test.tsx"))
    .filter((f) => forbidden.test(readFileSync(f, "utf8")));
  expect(bad).toEqual([]);
});
