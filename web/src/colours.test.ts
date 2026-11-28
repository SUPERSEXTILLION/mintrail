import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

it("has no hex colour literals outside tokens.css", () => {
  const bad = walk(__dirname)
    .filter((f) => !f.endsWith("tokens.css") && !f.endsWith("colours.test.ts"))
    .filter((f) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(f, "utf8")));
  expect(bad).toEqual([]);
});
