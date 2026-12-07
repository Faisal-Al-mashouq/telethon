// Captures every screen in English and Arabic with Playwright.
//   BASE=http://localhost:3100 OUT=../screenshots node scripts/screenshots.mjs [name-filter...]
// Needs a running app (`npm run dev -- -p 3100` or `npm run build && npm start -- -p 3100`).

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = path.resolve(process.env.OUT ?? "../screenshots");
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

/** Each shot runs in both languages. `setup` runs after load, before the capture. */
const shots = [
  { name: "console", path: "/console", viewport: DESKTOP },
  { name: "incident", path: "/incidents/INC-0409", viewport: DESKTOP },
  { name: "incidents-list", path: "/incidents", viewport: DESKTOP },
  { name: "aggregator", path: "/aggregator", viewport: DESKTOP },
  {
    name: "aggregator-case",
    path: "/aggregator/cases/AC-1031",
    viewport: DESKTOP,
  },
  { name: "aggregator-mcp", path: "/aggregator/mcp", viewport: DESKTOP },
  { name: "chat", path: "/chat", viewport: PHONE, presenter: false },
  { name: "scorecard", path: "/scorecard", viewport: DESKTOP },
];

const filters = process.argv.slice(2);
const selected = filters.length
  ? shots.filter((s) => filters.some((f) => s.name.includes(f)))
  : shots;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
for (const shot of selected) {
  for (const lang of ["en", "ar"]) {
    const context = await browser.newContext({
      viewport: shot.viewport,
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) =>
      console.error(`[${shot.name}-${lang}] page error:`, e.message),
    );
    await page.goto(`${BASE}/${lang}${shot.path}`, {
      waitUntil: "networkidle",
    });
    if (shot.presenter === false) {
      const collapse = page.locator("[data-presenter-collapse]");
      if (await collapse.count()) await collapse.click();
    }
    if (shot.setup) await shot.setup(page);
    await page.waitForTimeout(500);
    const file = path.join(OUT, `${shot.name}-${lang}.png`);
    await page.screenshot({ path: file, fullPage: shot.fullPage ?? false });
    console.log(file);
    await context.close();
  }
}
await browser.close();
