# CaseRelay + Sentinel: demo runbook

Confidential, team only. How to start the demo, what to click, what to say, how to reset, and what
to do if something breaks on stage. Checked on 2026-12-08 against branch `ajlan/sentinel` (dev and
production builds, no LLM key): the full Sentinel script 8 times (5 EN, 3 AR), the eSIM-only stage
path 4 times, the relay end to end 4 times, a reset before each run. The numbers were the same every
time.

`ajlan/sentinel` now also carries the design-gap fixes from `ajlan/design-gaps` (audit and answers
in [../GAPS.md](../GAPS.md)): the customer chat follows its own scoped view under `/api/customer/*`,
the server writes L0's lines, escalations are rate limited, a partner's fix can't be posted as another
partner, and `FRONTEND_ORIGIN` takes several origins. Rechecked on the merged branch (production
build, backend 8600, front end 3600, no LLM key): the full Sentinel script and the stage path in EN
and AR, the relay end to end (Arabic chat, English console, Nova's agent), and
`frontend/scripts/scenario5-walk.mjs`. Same numbers as below; the chat page called only
`/api/customer/*`, and none of its replies held an `ORD-` or `CR-` ID or the raw phone number.

Source of truth for the Sentinel behaviour is [DESIGN.md](DESIGN.md) (§14 is the 70 s script). The
pitch's own demo section is `telethon-pitch/PITCH-SCRIPT.md` (rev 3.1, "05 Demo").

---

## 1. Start the servers

The verification run used backend `8600` and front end `3600`. The examples below use the repo's
usual ports, **8000** and **3100**. Any free pair works, as long as the four places that name a
port agree: the backend `--port`, `FRONTEND_ORIGIN`, `NEXT_PUBLIC_CASERELAY_API_URL` and the front
end's `-p`.

Stage settings, and why:

| Variable | Value | Why |
|---|---|---|
| `STREAM_MAX_SECONDS` | `1800` | The live stream doesn't roll over in the middle of the demo (the default is 300 s) |
| `FRONTEND_ORIGIN` | `http://localhost:3100,http://127.0.0.1:3100` | CORS: must include the exact address in the browser bar. Several origins are allowed, comma-separated |
| `L0_API_KEY` | not set | Keyless is the safe stage default: rule-based L0 and a scripted L1. The server reads only its own environment. Pass `--env-file ../.env` only if you have rehearsed with the live model |

**Keep the backend on localhost, on the presenter's machine.** The staff API (`/api/state`,
`/api/stream`, `/api/commands`, `/api/sentinel/*`) has no authentication (GAPS #22): anyone who can
reach it can read every customer and approve, reset or spawn. Don't open it to the venue network. If
judges must use the chat on their own phones, put a reverse proxy in front that forwards only
`/api/customer/*` and `/api/health`, add the phone's origin to `FRONTEND_ORIGIN`, and build the front
end with that proxy's address. Don't call the staff side secured in Q&A.

Run the backend without `--reload` (a file save would restart it and wipe the demo). Optional:
`STATE_FILE=./var/state.json` keeps the relay demo across a backend crash (Sentinel always starts
fresh). A saved state keeps its old SLA clocks, so reset the relay within 5 minutes of going on stage.

Needs Node ≥ 20.19 (this PC: `C:\Users\ajlan\tools\node22`) and `uv`. Fresh worktree: `npm ci` in
`frontend/`, `uv sync` in `backend/`.

### Git Bash

```bash
# Terminal 1: backend
cd backend
STREAM_MAX_SECONDS=1800 FRONTEND_ORIGIN=http://localhost:3100,http://127.0.0.1:3100 \
  uv run uvicorn app.main:app --port 8000 --timeout-graceful-shutdown 1

# Terminal 2: front end, production build (recommended on stage: no compile pauses, no dev badge)
export PATH="/c/Users/ajlan/tools/node22:$PATH"
cd frontend
NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8000 npm run build   # ~1-2 min; the API URL is baked in
npm start -- -p 3100

# ...or the dev server (works too; each page compiles on its first visit, so open every tab once first)
NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8000 npm run dev -- -p 3100
```

### PowerShell

```powershell
# Window 1: backend
cd backend
$env:STREAM_MAX_SECONDS = "1800"; $env:FRONTEND_ORIGIN = "http://localhost:3100,http://127.0.0.1:3100"
uv run uvicorn app.main:app --port 8000 --timeout-graceful-shutdown 1

# Window 2: front end
$env:PATH = "C:\Users\ajlan\tools\node22;$env:PATH"
cd frontend
$env:NEXT_PUBLIC_CASERELAY_API_URL = "http://localhost:8000"
npm run build; if ($?) { npm start -- -p 3100 }
```

If you change the backend port, **rebuild** the front end: `NEXT_PUBLIC_*` is fixed at build time.

### Check it's up

```bash
curl -s http://127.0.0.1:8000/api/health            # {"status":"ok"}
curl -s http://127.0.0.1:8000/api/sentinel/metrics  # 3 zero metrics after a reset
```

Use `127.0.0.1`, not `localhost`, for `curl` and scripts on Windows: `localhost` tries IPv6 first
and uvicorn listens on IPv4 only, so every call waits ~2 s. The browser is not affected (measured:
the incident appears 0.3–1 s after the click).

---

## 2. URLs and tabs

| Tab | URL | Size |
|---|---|---|
| 1 Sentinel | `http://localhost:3100/en/sentinel` (or `/ar/sentinel`) | 1440 wide |
| 2 Customer chat | `http://localhost:3100/ar/chat` | phone size (390 px): DevTools device mode, or a narrow window |
| 3 L2 console | `http://localhost:3100/en/console` | 1440 |
| 4 Nova's portal | `http://localhost:3100/ar/nova` | 1440 |
| (spare) Overview | `/en/overview`: the relay live, with Sentinel's lane under it and the proof card **Found before the call** (customers Sentinel found, not a call, and the contacts from them). After the eSIM fix the lane reads "1 incident · Fixed · 3 with a person", the same words as Sentinel's page | |

**Keep it to these four tabs.** The browser allows 6 open connections to the backend. The
Sentinel tab uses 2 live streams and the others 1 each, so 4 tabs fit (tested: the approval
landed in 50–100 ms). A fifth or a duplicate tab can make the Approve click hang silently. Close
`/docs` and any old tabs. A hidden relay tab (chat, console, Nova) now closes its stream and
reopens it when shown, but the Sentinel tab keeps its two, so keep to four anyway.

The chat tab follows only the customer's own view (`/api/customer/state`, `/stream`,
`/commands`): it never sees other customers, order IDs or case IDs, and the server writes L0's
replies. Staff tabs are unchanged.

Presenter controls: **Shift+D** shows and hides the bar. It is hidden again on every page load.

---

## 3. Before going on stage (2 minutes)

1. Servers running with the settings in §1.
2. **Reset the relay demo** (within 5 minutes of going on stage: the seeded SLA clocks start at
   the reset): Shift+D → **Reset demo** → click again. This also clears the
   customer chat, which lives on the server (a chat left from a rehearsal won't start a new case),
   and turns Nova's agent back to Auto.
3. **Reset Sentinel**: on tab 1, Shift+D → **Reset Sentinel** → click again ("All clear today" comes
   back at once, with "Caught and fixed earlier · last 7 days" beside it).
4. **Reload tab 1** right before you start, then Shift+D so the inject buttons are ready.
5. Tab 2 shows the greeting. Have on a sticky note: the message `الشريحة الإلكترونية ما تنزل`,
   the phone `552147731`, the OTP `482916`.
6. Tab 3 shows "No case selected". Tab 4 shows Nova's empty queue.
7. Backup recording cued.

Command-line reset (both, same effect as the buttons):

```bash
curl -s -X POST http://127.0.0.1:8000/api/sentinel/demo/reset > /dev/null
curl -s -X POST -H "Content-Type: application/json" -d '{"type":"reset"}' http://127.0.0.1:8000/api/commands > /dev/null
```

---

## 4. The stage demo (PITCH-SCRIPT rev 3.1: 100 s, Sentinel first, then the relay)

### 4.1 Sentinel, eSIM only (Ajlan, ~45 s)

| t | Click | On screen (measured) | Say |
|---|---|---|---|
| 0:00 | none | Header: **Synthetic replay** chip, "12,000 pilot lines watched", Live · ~12–15 events/s right after a reset (higher once fixes flow). Six tiles at 0 under the eyebrow **Today · live**. Right column: one-line "All clear today · 0 pre-cases open", then **Caught and fixed earlier · last 7 days** (Sample): 8 incidents · 210 customers · 204 fixed and verified · 6 to a person · median 0.5 s · SAR 2,167, a per-day bar trend and 8 rows (Yesterday … 7 days ago, owner, customers, fix time, who approved, value) | "Twelve thousand synthetic subscribers, Soob's own service events, zero pre-cases right now. This week it already caught eight faults like this one." |
| 0:08 | **2 eSIM** | In 0.3–1 s: **Nova Mobile · 312 customers · Open**, 90 %. "Detected 0.x s after it became detectable". Title "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles". Linked change **NM-CHG-0877**: "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B, **5m before the first failure**". Cohort row "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B". Where the fault is: Cell **Normal** · Cohort **High 18.0 % vs 2.0 %** (n = 1,733) · Line **Normal** → **Row 2 → Nova Mobile** | "One group fails: Galaxy A56 phones on Nova's pool B profiles, eighteen percent against two, right after Nova changed its template. Sentinel names Nova." (Don't read the build number aloud.) The history moves below the incident while it is open. |
| 0:23 | point at the approval box | "312 customers: over the 200 cap" · "Runs on Nova Mobile's systems" · **Approve and fix 312** | "Over our cap, and it runs on Nova's systems, so a person approves." |
| 0:28 | **Approve and fix 312** | Status "Fixing", bar fills over ~8 s. Then **Fixed · 3 with a person**; "Needs a person: 3" with masked lines | "Nova re-sends each profile; a fix counts only when the download completes. 309 verified. Three didn't, so they go to a person with an honest ETA." |
| 0:40 | point at the tiles | **0.x s · 312 · 0 · 0 · 309 · SAR 2,036** ("Assumes SAR 6.59 per avoided contact"), still under "Today · live"; the 7-day history totals don't change | "312 affected, zero contacts, zero tickets." |

The AR and EN customer messages ("Sent to 309 customers", Arabic 217 · English 92) are lower on the
page under **Customer messages**: scroll only if there is time. Each now carries a header
"From: NovaMobile · 2 SMS parts · AR" (the English one is 3 parts, because "••" isn't in the GSM
alphabet), and the Arabic reads formal: «عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم
المنتهي بـ ••31، وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل». ETAs in the
"if we can't confirm" message are rounded up to :00 or :30.

### 4.2 The relay (Faisal, ~55 s)

| t | Tab | Click | On screen |
|---|---|---|---|
| 0:45 | 2 chat | Paste the message, Enter; phone `552147731`, Enter; OTP `482916`; tap the first **هذا هو** (5G unlimited eSIM) | Arabic replies, OTP, the order picked from a description (no order number), then "case opened" and the 4-step tracker |
| 1:03 | 3 console | Click the new **eSIM profile download fails** case at the top of "To review" | L1's live checks run (7–12 s with four tabs open; talk over them), then **L1 verdict 92 %**: "eSIM profiles ordered from Nova since 09:40 are not released on its SM-DP+"; Across operators **Nova 0 of 23 · Rawabi 27 of 28 · Sahab 34 of 35**. **How L1 got here** (7 checks, each tool call and what it returned) is just below the evidence |
| 1:18 | 3 console | Press **A**, then **A** again (or click **Approve and send**) | "Approved and sent · With Nova Mobile" |
| 1:22 | 4 Nova | none | The case arrives with its timer; Nova's agent (Auto) picks it up over MCP and posts the fix in ~20 s. `/ar/nova/mcp` shows the tool calls |
| 1:40 | 2 chat | none | Two Arabic updates (the cause, then the fix); the tracker reads تم الإصلاح |

The chat opens the case for the order the customer picks: the 5G unlimited eSIM is Scenario 5
(Nova). The SAR 50 top-up opens Scenario 1 (Soob) and the 5 GB add-on Scenario 3, so pick the eSIM.

Optional, if time: Shift+D → **Spawn 20 customers** before approving, so one approval tells 21
customers (the incident page then shows the 21 masked rows).

### 4.3 The full Sentinel script (DESIGN §14, ~70 s: booth, jury Q&A, longer slots)

Same start as 4.1, then:

| t | Click | On screen |
|---|---|---|
| 0:08 | **1 Payment** | < 1 s: "Card payments via PSP-2 captured, no order created", **Soob · 37**, linked deploy "soob-orders 2026.12.&lt;dd&gt;-r3 (build 4127) deployed, 2m before the first failure" (dd = today in Riyadh). Ticker routes read `mada · PSP-1`, `Card · PSP-2`, `Apple Pay · PSP-1`. "Fixing automatically", then **Fixed** ~4 s after the click (under the cap, Soob's own system: no approval) |
| 0:22 | **2 eSIM** → **Approve and fix 312** | As 4.1: 309 verified · 3 to a person, ~8 s |
| 0:50 | tiles | Customers affected **349** · contacts **0** · tickets **0** |
| 0:54 | **3 Silent** | "Paying for data but no data sessions on Data-XL lines with apn-v14" (unchanged: S-8 was not built), **Rawabi Connect · 412**, 75 %, no linked change. Three reasons: over the cap · includes a medium-risk action (the SAR 20 credit) · runs on Rawabi's systems |
| 1:00 | **Approve and fix 412** | ~8 s: **405 verified · 7 to a person**; messages mention the SAR 20 credit only to those whose credit ran |
| 1:08 | tiles, then scroll to **Guardrails** | **761 · 0 · 0 · 751 · SAR 4,949**; "Auto-fix success 100 % · False positives 0 %" |

Each inject button greys out once used; the numbers are exact on every run after a reset. The
7-day history (sample, 8 incidents · 210 customers) stays the same through every inject and every
reset: it is never added to the live tiles.

On the Sentinel page the presenter bar swaps the relay's scenario buttons, **Spawn 20 customers**
and **Partner fix** for Sentinel's inject buttons and **Reset Sentinel**. They come back on every
other page.

### 4.4a Closing Rawabi's and Sahab's cases (booth, Q&A)

Rawabi and Sahab have no portal or agent in the demo, so their cases (Scenarios 4 and 6) can't be
fixed from a screen. On any relay page: Shift+D → **Partner fix** (the wrench) posts the scenario's fix
as that partner's ops on the newest such open case, and its customers are told. It greys out when
there is none.

### 4.4 Numbers to expect (all synthetic, say "in our demo")

| | Payment | eSIM | Silent | Total |
|---|---|---|---|---|
| Owner | Soob | Nova Mobile | Rawabi Connect | |
| Affected | 37 | 312 | 412 | 761 |
| Approval | none (auto) | Layla | Layla | |
| Verified | 37 | 309 | 405 | 751 |
| To a person | 0 | 3 | 7 | 10 |
| Fix time after click | ~4 s | ~8 s | ~8 s | |

Tiles: stage path (eSIM only) **312 · 0 · 0 · 309 · SAR 2,036**; full script **761 · 0 · 0 · 751 ·
SAR 4,949** (SAR 6.59 per avoided contact, the deck value and the
code's default for `SENTINEL_COST_PER_CONTACT_SAR`). Detection latency reads 0.1–0.5 s, or a few dozen ms (shown as "36 ms", never "0.0 s").

---

## 5. Reset between rehearsals

| What | How | Notes |
|---|---|---|
| Sentinel | Shift+D → **Reset Sentinel** ×2 on the Sentinel tab, or `POST /api/sentinel/demo/reset` | Fresh seeded world, every playbook back on, inject buttons enabled again. No reload needed, but reload before going on stage |
| Relay (chat, console, incidents, Nova) | Shift+D → **Reset demo** ×2 on any staff tab, or `POST /api/commands {"type":"reset"}` | Also resets the chat on the server and Nova's agent to Auto. Do it before **every** rehearsal: the chat won't start a second case on top of a finished one |
| Both servers | Ctrl+C both, start again | State is in memory only: a restart is a full reset |

The two resets are independent: resetting the relay doesn't touch Sentinel, and the other way round.

---

## 6. If something fails on stage

Rule: don't debug on stage. Say "this is the recording of the same run" and switch to the video.

| Symptom | Do this |
|---|---|
| A Sentinel number looks wrong, or you clicked the wrong inject | Shift+D → Reset Sentinel ×2 → inject again. Each inject is exact per reset |
| Approve does nothing / spins | Too many tabs on the backend (connection limit). Close the other tabs, reload the Sentinel tab, click Approve again (a second approve after the first went through is answered "already done", never twice) |
| Sentinel page says "Sentinel runs on the CaseRelay server" | The front end was built or started without `NEXT_PUBLIC_CASERELAY_API_URL`. Restart it with the variable (rebuild for `npm start`) |
| Badge says reconnecting / page frozen | Backend down or restarted: start it, reload the tab, Reset Sentinel |
| Chat doesn't ask for the phone number | The relay wasn't reset after a rehearsal. Reset demo ×2, reload the chat tab, paste the message again |
| Chat says "Something didn't go through" | The customer commands share one rate limit (a burst of 80, 60 a minute). After heavy rehearsal clicking, wait a few seconds and send it again |
| Chat won't open a case | A case opens only from the order step (after the phone, the code and an order pick). Reset demo ×2, reload the chat tab, start again |
| L1 seems stuck | It takes 7–12 s. Keep talking about the comparison bar; if it passes 30 s, use the recording |
| Sentinel not demoable at all | PITCH-SCRIPT fallback: skip to the relay, use the spare time on Spawn 20 customers → one approval tells 21 |
| Everything is down | Screenshots in `telethon-pitch/screenshots/` (`sentinel-en-stage-*` match the stage path) |

---

## 7. Guardrails talking points (what the backend actually enforces)

These are Sentinel's. The agreed answers to questions about the relay (who pays, the SLA, whether
the verdict is the model's, what 92% means) are in [../JUDGE-QA.md](../JUDGE-QA.md).

- **A person approves anything big, risky or outside Soob.** Auto-fixes only run when they are
  low-risk, reversible, on Soob's own systems and under **200 customers**. The 312 and 412 need
  Layla's click; only Soob staff can approve (`l1`, `nova-ops`, `sentinel` are refused).
- **Never "fixed" before it's verified.** Each customer counts as fixed only when the follow-up
  event arrives (the download completes, a session starts). One retry, then a person; those
  customers get an honest ETA, not "fixed".
- **Evidence, not a guess.** Every incident shows the cell / cohort / line check, the cohort table
  with its siblings, the linked change and its timing, the confidence, and the events behind it.
- **Privacy by design.** Metadata and service events only (no content, browsing or message bodies).
  Keyed-hash (HMAC) pseudonymous IDs in detection; masked numbers (`+966 5• ••• ••31`); location
  only at cell level. Ingest refuses phone numbers, names, coordinates and free text (422).
- **Statistics with a floor.** Cohort rates need at least 30 lines; background traffic and a
  healthy control group stay at 0 pre-cases.
- **Kill switches.** Every playbook can be stopped at once from the Playbooks table; queued
  auto-actions stop immediately and an approval with a stopped playbook is refused.
- **Honest numbers.** "Contacts avoided" is provisional (24 h window still open) and the SAR value
  is labelled as an assumption (SAR 6.59 per contact).
- **Regulation.** Built to SAMA and CST expectations and the PDPL; pilot path through the CST
  sandbox. Say "built to", not "compliant".
- **What is not secured (say so if asked).** The customer chat is scoped on the server: its own
  view, masked numbers, no IDs, L0's lines written by the server, escalations only for its own
  orders and rate limited. The staff and demo APIs have no login yet (roadmap: staff SSO with
  roles); the OTP is a demo mock (roadmap: server-side OTP via an SMS gateway or Nafath). Answers
  for every open gap are in [../GAPS.md](../GAPS.md).
- **Honesty line.** All data is synthetic and the demo is deterministic; the detection, grouping,
  approval and verification are real code with tests.

---

## 8. Screenshots for the deck

`C:\Users\ajlan\Projects\telethon-pitch\screenshots\`, 1440×900 (chat 390×844), taken from this
build at SAR 11 per avoided contact (the old default; the backend now defaults to SAR 6.59):

- Sentinel, full script: `sentinel-{en,ar}-01-idle`, `-02-payment-incident`, `-02b-payment-fixed`,
  `-03-esim-blast-radius`, `-03b-esim-fixing`, `-04-remediated`, `-04b-fix-and-messages`,
  `-05-silent-failure`, `-06-silent-fixed`, `-07-guardrails`, `-08-overview-tile` (the old
  Overview's one-line Sentinel tile; the new Overview is `overview-v2-*` below).
- Sentinel, stage path (eSIM only): `sentinel-{en,ar}-stage-01-esim-incident`,
  `-stage-02-esim-fixed`, `-stage-03-fix-and-messages`.
- Relay: `caserelay-ar-01-chat-mid-conversation`, `-ar-02-chat-case-opened`,
  `-en-03-console-l1-investigating`, `-en-04-console-l1-verdict`, `-en-05-console-how-l1-got-here`,
  `-en-06-console-grouped`, `-en-07-console-approved`, `-en-08-incident-sent-to-nova`,
  `-en-09-incident-fixed`, `-ar-10-chat-customer-updated`, `-en-11-incidents`,
  `-{en,ar}-12-aggregator-portal`, `-en-12b-aggregator-case`, `-en-13-aggregator-mcp`,
  `-en-14-scorecard`, `-{en,ar}-15-overview` (the old Overview, stat tiles first).
- Overview v2, "The relay, live": `overview-v2-{en,ar}-01-fresh` (after a reset: the five stage
  cards with their trend lines, Sentinel "All clear", **Found before the call** watching) and
  `overview-v2-{en,ar}-02-live` (after the eSIM fix: Sentinel's lane "1 incident · Fixed · 3 with
  a person", **Found before the call** 312 · 0 contacts from them). Use these in the deck, not
  `-15-overview` or `-08-overview-tile`. Retake them from this build: the stage cards now carry
  trend lines, and the lane uses Sentinel's own status words.

---

## 9. Known, not fixed (non-blocking)

- While a batch of customer messages goes out (~2 s after the payment inject, and during each
  approved fix), the Live events list replaces all its rows every half second. Rows only fade in
  when one or two arrive at once (never under reduced motion), so a batch swaps in without blinking.
- The events/s badge rises to ~50 during a fix (the verify outcomes count as events).
- The Playbooks table counts runs per playbook; PB-09 (notify) stays at 0 because messages aren't
  counted as actions (DESIGN §15 #16).
