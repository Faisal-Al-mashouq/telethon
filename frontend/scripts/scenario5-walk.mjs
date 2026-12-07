// Walks Scenario 5 (eSIM, Nova) end to end with no reloads and captures each step.
// An Arabic customer chats at 390px; Layla reviews in English at 1440px; both tabs share one demo
// state. Ends with the incident, portal and scorecard in Arabic.
//
// Local mode (the built-in engine; the demo lives in the browser):
//   BASE=http://localhost:3100 node scripts/scenario5-walk.mjs
// Remote mode (the front end was started with NEXT_PUBLIC_CASERELAY_API_URL pointing at the backend):
//   BASE=http://localhost:3100 CASERELAY_API_URL=http://localhost:8000 node scripts/scenario5-walk.mjs
// NEXT_PUBLIC_CASERELAY_API_URL is read too when CASERELAY_API_URL is unset. Remotely the walk resets
// the server's demo first and reads the case id from GET /api/state, since the browser doesn't keep
// the demo data. MOTION=reduce runs with reduced motion; OUT sets the screenshot folder.
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const API =
  (
    process.env.CASERELAY_API_URL ||
    process.env.NEXT_PUBLIC_CASERELAY_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "") || undefined;
const api = async (path, init) => {
  const res = await fetch(`${API}${path}`, init);
  if (!res.ok)
    throw new Error(`${init?.method ?? "GET"} ${API}${path}: ${res.status}`);
  return res.json();
};
const OUT = process.env.OUT ?? "../screenshots/scenario-5";
await mkdir(OUT, { recursive: true });
const errors = [];
const b = await chromium.launch();
const c = await b.newContext({
  reducedMotion: process.env.MOTION === "reduce" ? "reduce" : "no-preference",
});
const watch = (p, tag) => {
  p.on("pageerror", (e) => errors.push(`${tag} ${e.message}`));
  p.on(
    "console",
    (m) => m.type() === "error" && errors.push(`${tag} ${m.text()}`),
  );
};
const chat = await c.newPage();
watch(chat, "chat");
await chat.setViewportSize({ width: 390, height: 844 });
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
await chat.goto(`${BASE}/ar/chat`, { waitUntil: "networkidle" });
await chat.evaluate(() => localStorage.clear());
if (API)
  await api("/api/commands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "reset" }),
  });
await chat.goto(`${BASE}/ar/chat`, { waitUntil: "networkidle" }); // fresh demo; the walk starts here
await chat.waitForTimeout(600);
await shot(chat, "01-chat-greeting-ar");
await chat
  .getByRole("textbox", { name: "الرسالة" })
  .fill("الشريحة الإلكترونية ما تتفعل، الكود ينقرأ بس الملف ما يتحمل");
await chat.keyboard.press("Enter");
await chat
  .getByRole("textbox", { name: "رقم الجوال" })
  .waitFor({ timeout: 10000 });
await chat.getByRole("textbox", { name: "رقم الجوال" }).fill("552147731");
await chat.keyboard.press("Enter");
const code = chat.getByRole("textbox", { name: "الرمز المكون من 6 أرقام" });
await code.waitFor({ timeout: 10000 });
await shot(chat, "02-chat-otp-ar");
await code.pressSequentially("482916");
await chat
  .getByRole("button", { name: /^اختر/ })
  .first()
  .waitFor({ timeout: 10000 });
await chat.waitForTimeout(500);
await shot(chat, "03-chat-order-pick-ar");
await chat.getByRole("button", { name: /^اختر/ }).first().click();
await chat.waitForTimeout(2500);
await shot(chat, "04-chat-case-opened-ar");

const con = await c.newPage();
watch(con, "console");
await con.setViewportSize({ width: 1440, height: 900 });
await con.goto(`${BASE}/en/console`, { waitUntil: "networkidle" });
await con.waitForTimeout(800);
const caseId = API
  ? (await api("/api/state")).chat.caseId
  : await chat.evaluate(
      () =>
        JSON.parse(localStorage.getItem("caserelay-demo-v1")).state.data.chat
          .caseId,
    );
if (!caseId) throw new Error("The chat hasn't opened a case");
await con.locator(`[data-case="${caseId}"]`).first().click();
await con.waitForTimeout(1500);
await shot(con, "05-console-investigating-en");
await con
  .getByRole("heading", { name: /L1 verdict/ })
  .first()
  .waitFor({ timeout: 30000 });
await con.waitForTimeout(800);
await shot(con, "06-console-verdict-en");
// The presenter panel is hidden until Shift+D.
await con.keyboard.press("Shift+D");
await con.getByRole("button", { name: "Spawn 20 customers" }).click();
await con.waitForTimeout(2000);
await shot(con, "07-console-grouped-en");
await con
  .getByRole("button", { name: /Approve and send/ })
  .first()
  .click();
await con.waitForTimeout(1500);
await shot(con, "08-console-approved-en");
await con.getByRole("link", { name: "Incident", exact: true }).click();
await con.waitForTimeout(2000);
await shot(con, "09-incident-sent-to-nova-en");
await con
  .getByText(/fixed|Fixed/)
  .first()
  .waitFor({ timeout: 40000 })
  .catch(() => {});
await con.waitForTimeout(16000);
await shot(con, "10-incident-fixed-timer-stopped-en");
await chat.bringToFront();
await chat.waitForTimeout(1500);
await shot(chat, "11-chat-customer-updated-ar");
await chat.evaluate(() => {
  const l = document.querySelector('[role="log"]');
  if (l) l.scrollTop = l.scrollHeight;
  window.scrollTo(0, document.body.scrollHeight);
});
await chat.waitForTimeout(400);
await shot(chat, "11b-chat-customer-updated-bottom-ar");
await con.bringToFront();
await con.locator('a[hreflang="ar"]').first().click();
await con.waitForTimeout(1500);
await shot(con, "12-incident-fixed-ar");
// Nova's portal is its own app: opened by address, with no link from Soob's screens.
await con.goto(`${BASE}/ar/nova`, { waitUntil: "networkidle" });
await con.waitForTimeout(1500);
await shot(con, "13-nova-portal-ar");
await con.goto(`${BASE}/ar/scorecard`, { waitUntil: "networkidle" });
await con.waitForTimeout(1500);
await shot(con, "14-scorecard-after-ar");
const txt = await chat.locator("body").innerText();
console.log("chat has ORD-?", /ORD-|CR-\d/.test(txt));
console.log("errors", JSON.stringify(errors, null, 1));
await b.close();
