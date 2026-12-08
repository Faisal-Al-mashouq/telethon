// Walks the demo stage (/[lang]/demo) frame by frame with the clicker's keys, the way the pitch
// runs it, and captures every frame: each locale at 1920 × 1080 and 1366 × 768. It checks that the
// artboard never scrolls or clips, that no big figure runs into its label, that captions are shown
// whole, and logs each lane's mode (live or staged) from the presenter bar and how long steps 0-8
// took at the walk's pace (the target is 100 s). AUTO=1 lets auto-play (P) drive instead.
//
//   BASE=http://localhost:3710 node scripts/stage-walk.mjs
//
// LOCALES=en,ar and SIZES=1920x1080,1366x768 narrow the run; OUT sets the screenshot folder
// (default ../docs/demo/shots); MOTION=reduce runs with reduced motion; SCHEME=dark runs the browser
// in dark mode (the stage must stay light). Every frame is also checked for squeezed lines. The walk waits on each frame
// as long as the pitch would, so a full run takes a few minutes. Start each locale on a fresh tab:
// the walk resets the run with R R first, so the backend (if any) starts from a clean demo.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = (process.env.BASE ?? "http://localhost:3710").replace(/\/+$/, "");
const OUT = process.env.OUT ?? "../docs/demo/shots";
const LOCALES = (process.env.LOCALES ?? "en,ar").split(",");
const SIZES = (process.env.SIZES ?? "1920x1080,1366x768")
  .split(",")
  .map((s) => s.split("x").map(Number));

/**
 * How long each frame plays before the next press, at a normal presenting pace: its reveal plus a
 * few seconds of talk (ms). Frame 6 approves with A A first; frame 8 is read to the end.
 */
const DWELL = [5000, 10000, 7000, 11000, 9500, 9500, 5000, 7000, 15000];
const AUTO = process.env.AUTO === "1";
const NAMES = [
  "0-watching",
  "1-detect",
  "2-guardrail",
  "3-fix",
  "4-chat",
  "5-investigate",
  "6-approve",
  "7-partner",
  "8-scale",
];

await mkdir(OUT, { recursive: true });
const problems = [];
const browser = await chromium.launch();

for (const [width, height] of SIZES) {
  for (const locale of LOCALES) {
    const tag = `${locale}-${width}`;
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion:
        process.env.MOTION === "reduce" ? "reduce" : "no-preference",
      // SCHEME=dark walks a presenter laptop in dark mode: the stage must still be light.
      colorScheme: process.env.SCHEME === "dark" ? "dark" : "light",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(`${tag} pageerror ${e.message}`));
    page.on(
      "console",
      (m) =>
        m.type() === "error" &&
        // With the backend stopped the browser and the store log every refused call, and the
        // lanes fall back to staged: expected, not a problem.
        !/ERR_CONNECTION_REFUSED|Backend unreachable|stream: connection lost/.test(
          m.text(),
        ) &&
        problems.push(`${tag} ${m.text()}`),
    );
    await page.goto(`${BASE}/${locale}/demo`, { waitUntil: "networkidle" });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: "networkidle" });
    // A fresh run: R R resets Sentinel and the relay and opens Hana's case.
    await page.keyboard.press("r");
    await page.keyboard.press("r");
    // Wait for the presenter's Ready tick (the bar is opened only to read it, then closed).
    await page.keyboard.press("Shift+D");
    await page
      .locator("[data-ready=true]")
      .waitFor({ timeout: 10_000 })
      .catch(() => problems.push(`${tag} not ready after 10 s`));
    const lanes = await page.$$eval("[data-lane]", (els) =>
      els.map((e) => `${e.dataset.lane}=${e.dataset.mode}`).join(" "),
    );
    await page.keyboard.press("Shift+D");
    // L1 runs ~12 s on Hana's case; a rehearsed pitch starts well after that.
    await page.waitForTimeout(1500);

    const started = Date.now();
    if (AUTO) await page.keyboard.press("p");
    for (let i = 0; i < NAMES.length; i++) {
      if (AUTO) {
        await page
          .locator(`[data-step=${NAMES[i].slice(2)}]`)
          .waitFor({ timeout: 30_000 });
        if (i === 8) await page.waitForTimeout(1500);
        else await page.waitForTimeout(DWELL[i] - 2500);
      } else {
        if (i > 0) await page.keyboard.press("PageDown");
        if (i === 6) {
          // L2: A A approves; the next press moves on.
          await page.waitForTimeout(1500);
          await page.keyboard.press("a");
          await page.keyboard.press("a");
          await page.waitForTimeout(DWELL[i] - 1500);
        } else await page.waitForTimeout(DWELL[i]);
      }
      await page.screenshot({ path: `${OUT}/${tag}-${NAMES[i]}.png` });
      const fit = await page.evaluate(() => {
        const doc = document.documentElement;
        const art = document.querySelector("[data-artboard]");
        const box = art?.getBoundingClientRect();
        // Anything inside a frame that overflows its region would be clipped on screen.
        const clipped = [...document.querySelectorAll("[data-region]")]
          .filter((el) => el.scrollHeight > el.clientHeight + 1)
          .map((el) => el.dataset.region);
        // A big figure's glyphs must end above the label under it.
        const overlaps = [...document.querySelectorAll("[data-big-number]")]
          .map((el) => {
            const label = el.nextElementSibling;
            if (!label) return null;
            const a = el.getBoundingClientRect();
            const b = label.getBoundingClientRect();
            return a.bottom > b.top + 1 && b.bottom > a.top
              ? `${el.textContent}/${label.textContent}`
              : null;
          })
          .filter(Boolean);
        // Any line of text whose line height is shorter than its font: its glyphs spill onto the
        // line above or below (how "Layla Al-Qahtani" ran into "L2 reviewer").
        const squeezed = [...(art?.querySelectorAll("*") ?? [])]
          .filter(
            (el) =>
              el.childElementCount === 0 &&
              el.textContent.trim() !== "" &&
              !el.closest("[data-big-number]"),
          )
          .filter((el) => {
            const cs = getComputedStyle(el);
            const lh = parseFloat(cs.lineHeight);
            return Number.isFinite(lh) && lh < parseFloat(cs.fontSize) * 0.95;
          })
          .map((el) => el.textContent.trim().slice(0, 30));
        const bg = getComputedStyle(art ?? doc).backgroundColor.match(
          /\d+(\.\d+)?/g,
        );
        const dark = bg
          ? (Number(bg[0]) + Number(bg[1]) + Number(bg[2])) / 3 < 128
          : false;
        const cap = document.querySelector("[data-caption]");
        return {
          overlaps,
          squeezed,
          dark,
          captionCut: cap
            ? cap.scrollWidth > cap.clientWidth + 1 ||
              cap.getClientRects().length > 1 ||
              cap.getBoundingClientRect().height >
                (80 * (art?.getBoundingClientRect().height ?? 1080)) / 1080
            : false,
          scrolls:
            doc.scrollHeight > window.innerHeight + 1 ||
            doc.scrollWidth > window.innerWidth + 1,
          outside:
            !box ||
            box.left < -1 ||
            box.top < -1 ||
            box.right > window.innerWidth + 1 ||
            box.bottom > window.innerHeight + 1,
          clipped,
          caption: document.querySelector("[data-caption]")?.textContent,
          number: document.querySelector("[data-number]")?.textContent,
        };
      });
      if (fit.scrolls) problems.push(`${tag} ${NAMES[i]}: page scrolls`);
      if (fit.outside) problems.push(`${tag} ${NAMES[i]}: artboard off screen`);
      if (fit.overlaps.length)
        problems.push(
          `${tag} ${NAMES[i]}: overlaps ${fit.overlaps.join(", ")}`,
        );
      if (fit.squeezed.length)
        problems.push(
          `${tag} ${NAMES[i]}: lines squeezed ${fit.squeezed.join(" | ")}`,
        );
      if (fit.dark) problems.push(`${tag} ${NAMES[i]}: stage renders dark`);
      if (fit.captionCut)
        problems.push(`${tag} ${NAMES[i]}: caption cut or wrapped`);
      if (fit.clipped.length)
        problems.push(`${tag} ${NAMES[i]}: clipped ${fit.clipped.join(",")}`);
      console.log(`${tag} ${NAMES[i]} | ${fit.number} | ${fit.caption}`);
      if (i === 7) {
        const total = (Date.now() - started) / 1000;
        console.log(`${tag} steps 0-7 took ${total.toFixed(1)} s`);
      }
      if (i === 8) {
        const total = (Date.now() - started) / 1000;
        console.log(
          `${tag} steps 0-8 took ${total.toFixed(1)} s (target 100 s)`,
        );
        if (total > 100)
          problems.push(`${tag}: steps 0-8 took ${total.toFixed(1)} s`);
        // Next does nothing here; keys 1-2 pick the other operator sizes.
        await page.keyboard.press("PageDown");
        if ((await page.getAttribute("[data-step]", "data-step")) !== "scale")
          problems.push(`${tag}: Next moved off the money frame`);
        for (const [key, size] of [
          ["1", "platform"],
          ["2", "mvno"],
        ]) {
          await page.keyboard.press(key);
          await page.waitForTimeout(900);
          await page.screenshot({ path: `${OUT}/${tag}-8-scale-${size}.png` });
          const n = await page.textContent("[data-number]");
          console.log(`${tag} 8-scale-${size} | ${n}`);
        }
      }
    }
    console.log(`${tag} lanes: ${lanes}`);
    await context.close();
  }
}

await browser.close();
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  ${p}`);
  process.exitCode = 1;
} else {
  console.log("\nNo problems: no scrolling, no clipping, no errors.");
}
