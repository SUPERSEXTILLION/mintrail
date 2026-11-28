import { spawn } from "node:child_process";

const PORT = 4179;
const URL = `http://127.0.0.1:${PORT}/?fixtures=1`;

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let playwright;
  try {
    playwright = await import("playwright");
  } catch {
    console.log("Playwright not installed in web/node_modules; skipping browser smoke.");
    process.exit(0);
  }

  const srv = spawn("npx", ["vite", "preview", "--port", String(PORT), "--host", "127.0.0.1"], {
    stdio: "ignore",
  });
  try {
    await waitForServer(URL);
    const browser = await playwright.chromium.launch();
    for (const [label, viewport] of [
      ["desktop-1440", { width: 1440, height: 900 }],
      ["mobile-390", { width: 390, height: 844 }],
    ]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      for (const route of ["/", "/accounts", "/transactions", "/imports", "/recurring", "/settings"]) {
        await page.goto(`http://127.0.0.1:${PORT}${route}?fixtures=1`, { waitUntil: "networkidle" });
      }
      if (errors.length > 0) {
        throw new Error(`Smoke errors on ${label}: ${errors.join("; ")}`);
      }
      await page.close();
      console.log(`PASS ${label}`);
    }
    await browser.close();
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
