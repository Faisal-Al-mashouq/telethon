# Demo Flow: build design for the stage and the Sentinel history

Confidential, team only. Written 2026-12-08 by the design lead on `ajlan/demo-ready` (cut from
`ajlan/overview-showcase` 0ebd162). Two builders work from this file in parallel:

- **Builder A, "Stage"**: a presenter stage at `/[lang]/demo` that tells the whole story in 9 frames
  (0–8), one key press each, plus a reusable `PhoneFrame` used by `/[lang]/chat` and the stage.
- **Builder B, "History"**: Sentinel and Incidents show a believable last 7 days on load, a compact
  all-clear, and the Sentinel wording fixes S-1…S-8 from the seed spec.

Why: the judges are Saudi telecom executives. They have to see actions, scale and money in one
flow they can follow from the back of the room. It doesn't have to be 100 % live; it must never
break on stage, and it must never claim a number we can't source.

Read first (context, not to edit): [../sentinel/DEMO-RUNBOOK.md](../sentinel/DEMO-RUNBOOK.md),
[../OVERVIEW.md](../OVERVIEW.md), [../GAPS.md](../GAPS.md),
`C:/Users/ajlan/Projects/telethon-pitch/work/DEMO-SEED-SPEC.md` (§1.1, §2.7, §3.8),
`C:/Users/ajlan/Projects/telethon-pitch/PITCH-SCRIPT.md` (rev 7, "05 Demo").

---

## 0. Rules for both builders

1. **Beats that must still land, click for click** (the pitch and the old 4-tab path keep working):
   - Sentinel: reset → **2 eSIM** → Nova Mobile · 312 · 18.0 % vs 2.0 % (n = 1,733) → over the 200 cap →
     a person approves → **309 verified + 3 to a person** → tiles **312 · 0 · 0 · 309** (· SAR 2,036 at SAR 6.59).
   - Relay: Hana chats about her 5G eSIM in Arabic → L1 investigates (92 %, Nova 0 of 23 · Rawabi 27 of 28 ·
     Sahab 34 of 35) → L2 approves with **A A** → Nova's agent fixes over MCP (~17 s) → Hana is told in Arabic.
2. **No engine or scenario data changes.** Don't touch `frontend/src/data/{engine,engineStory,scenarios,fixtures,
   contentExport,storyDelta,commands}.ts`, `backend/app/domain/*`, `backend/app/seed/content.json`,
   `backend/tests/golden/*`, `backend/app/l1/seed.json`. The TS and Python engines are parity-locked.
3. **Every changed source file has its own test file** (`python scripts/check_component_tests.py --base origin/main`).
   Pages and layouts are exempt (`.github/test-exempt.txt`); everything else is not.
4. **EN + AR for every string**, Arabic mirrors English keys (`messages.test.ts`), RTL layouts, Western digits.
5. **Never invent a money number.** Money comes only from §5 (one module, each value with its source label).
   Demo numbers come from the live engine, or from the staged fallback whose constants are the engine's own
   rehearsed values (§3.6), each pinned in a test.
6. Formatting `npx prettier --check --end-of-line auto`; `contentExport`/`engineStory` tests fail locally only
   because of CRLF (CI on Linux is the truth).
7. Small commits, `git add <your paths>` only (never `-A`), message ends with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. If `.git/index.lock` exists, wait and retry. **Don't push.**
8. Ports: **A = front end 3710, backend 8710. B = front end 3720, backend 8720.** Never touch
   3100/8000/3600/8600/3900/8900/3840/8840/3800/8800/3810/8810. Kill every server you start before you finish (§8).
9. Confidential: never put the product, team or idea into a web search or external service. Never commit `.env`,
   never print keys. Run keyless (rule-based L0, scripted L1).

---

## 1. What exists and what can be driven (inventory)

| Need | Already there | How the stage drives it |
|---|---|---|
| Sentinel world, 12,000 lines, live ticker, events/s | `backend/app/sentinel/*`, `GET /api/sentinel/state`, `GET /api/sentinel/stream` (SSE `snapshot` + notices) | `createSentinelApi(apiBaseUrl()).subscribe(...)` from `features/sentinel/sentinelApi.ts` (read-only import) |
| Reset Sentinel | `POST /api/sentinel/demo/reset` → snapshot | `api.reset()` |
| Plant the eSIM fault | `POST /api/sentinel/demo/inject {"defect":"esim"}`; 409 `code:"already_injected"` if done | `api.inject("esim")`; treat `already_injected` as success |
| Approve the 312 fix | `POST /api/sentinel/incidents/{id}/playbook {"approvedBy":"layla"}` (only Soob staff) | `api.approve(id, CURRENT_REVIEWER)`; the incident is the one with `ruleId "INV-04"` and `ownerAggregatorId "nova"` |
| Fix progress, 309 / 3, SMS preview, AR 217 · EN 92 | snapshot `incidents[].remediation` (`verified`, `escalated`, `total`, `state`), `.notifications` (`fixed` Localized text, `sentByLanguage`) | read from the stream |
| Relay state (cases, incidents, operator cases, notifications) | `useDemo` (`store/demo.ts`), staff audience on any non-`/chat` path; remote when `NEXT_PUBLIC_CASERELAY_API_URL` is set, else the local engine in the browser | `useDemo((s) => s.data)` |
| Reset the relay | staff command `{"type":"reset"}` | `useDemo.getState().reset()` (also clears the chat and turns Nova's agent to Auto) |
| Hana's case | staff command `escalate` (no chat-step guard on the staff route; the guard is on `/api/customer/*`) with `orderId "ORD-77812"` (→ Scenario 5, Nova eSIM), `locale "ar"`, `channel "chat"` | `useDemo.getState().escalate({ orderId: "ORD-77812", text: "الشريحة الإلكترونية ما تنزل", locale: "ar", channel: "chat" })`; the case id is then `data.chat.caseId` |
| 20 more customers with the same fault | staff command `spawn {count:20, scenarioId:5}`; L1 has already finished them; they group with Hana's case | `useDemo.getState().spawn(20, 5)` |
| L1's tool calls and verdict | `GET /api/cases/{id}/investigation` (started on first read; poll 1 s): `calls[]` (`tool`, `args`, `finding`, `signal`, `atMs`), `verdict` | `useL1Run(caseId, true)` + `visibleCalls(run, elapsed)` from `features/console/{useL1Run,l1Run}.ts` (read-only imports). Tools for Scenario 5: `orders.read`, `logfire.query_traces`, `logfire.query_logs`, `deploys.recent`, `logfire.query_metrics`, `operator.status`, `runbooks.search` (from `l1/seed.json`; there is no `payments.read` in this scenario, so don't show one) |
| L2 approve | staff command `approve {caseId}` once the case is in review (L1 done, ~11 s after the escalate) | `useDemo.getState().approve(caseId)` |
| Nova's agent fixes | runs **server-side** on the backend tick (`AGENT_STEP_SECONDS` new 5 · acknowledged 5 · fixing 7 → ~17 s); locally `AgentRunner` ticks the browser engine | watch `data.aggregatorCases[*]` (status, `thread[]`) and `data.notifications` for Hana's case |
| Hana is told | `data.notifications` with `caseId` = Hana's case: `ack` at approve, `fixed` at the fix; bodies in Arabic | render as chat update bubbles in the phone |
| Presenter bar | `components/app/PresenterBar.tsx`, Shift+D, mounted on every page by `AppProviders` | stays as is; the stage has its own keys |

Connection budget: the browser allows 6 connections to the backend. The stage uses 2 streams (relay + Sentinel)
plus short L1 polls. **On stage, the stage tab is the only tab open on that backend** (at most 3 others).

---

## 2. Builder A: the stage, `/[lang]/demo`

### 2.1 Frame and scale

- A fixed **1920 × 1080 artboard**, scaled to fit the window with `transform: scale(min(vw/1920, vh/1080))`,
  centred, letterboxed on the page background. Everything is laid out in artboard pixels, so 1366 × 768
  (scale 0.711) looks the same as 1920 × 1080. No reflow, no scrollbars (`position: fixed; inset: 0`).
- Type at artboard size: caption **44 px** semibold; hero numbers **120–160 px** tabular; labels **28 px**;
  nothing under **22 px** (→ 15.6 px at 1366). AA contrast on a washed-out projector: the stage uses the
  light surface tokens with ink text whatever the saved appearance; accent only on the one thing to look at.
- Regions (EN; AR mirrors):

```
┌──────────────────────────────────────────────────────────────────────────── 1920 ┐
│ ◎ CaseRelay   Nova Mobile incident · live              ●●●○○○○○○  3/8   [•]live │  96 top bar
├───────────────────────────────────────────────────────┬──────────────────────────┤
│                                                       │                          │
│   LIVE UI REGION (1240 wide)                          │   SIDE (600 wide):       │  816
│   the one part of the product that matters now       │   phone, or the number   │
│                                                       │   panel                  │
├───────────────────────────────────────────────────────┴──────────────────────────┤
│  One short caption line, 44 px                                  312 · 0 · 0 · 309 │  168 caption bar
│  ‹ Back                                    synthetic data · real code     Next › │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- Top bar: product mark, a one-line context, 9 progress dots (current filled), "3/8", and a **presenter-only**
  source dot (green = live backend, grey = staged) that shows only while the presenter bar is open
  (`html[data-presenter=open]`). The audience never sees the word "staged".
- Caption bar: one line (EN/AR from `demo.json`), the step's **tangible number** at the end side, Back/Next
  buttons (48 px targets) and the honesty line "Synthetic data · real code" / «بيانات اصطناعية · كود حقيقي».

### 2.2 Keys (clicker-friendly)

| Key | Action |
|---|---|
| `→`, `PageDown`, `Space`, `Enter`, on-screen **Next** | Next **always responds**: if the frame is still animating (or a live fix is still verifying), the first press finishes it instantly (§2.4a); the next press moves on. Same in RTL (clickers send PageDown). Does nothing on step 8 once its figures have landed |
| `←`, `PageUp`, on-screen **Back** | Previous step, shown in its settled state (no re-run of live actions) |
| `R` then `R` within 3 s | Reset run: reset Sentinel + reset relay + prepare (§2.3), back to step 0. First R shows "Press R again to reset" in the top bar |
| `A` then `A` within 4 s (step 6 only) | Approve, like the console; once approved, A A moves on like Next |
| `1`–`3` (step 8 only) | Pick the operator size (step 8 opens on 3, the national operator) |
| `P` | Auto-play: the stage advances itself at the target pace (§2.4a), approving on step 6, and stops on step 8. Any other key (or a click on Back/Next) takes back control and then does its job. Presenter bar shows "Auto-play" |
| `0`–`8` with Shift | Jump to a step (rehearsal) |
| `.` or `B` | Blank the artboard to the background (clicker "blank" key); any key brings it back |
| `F` | Toggle fullscreen |

Ignore keys while focus is in an input (`isTypingTarget` from `lib/keys.ts`), with modifiers other than Shift,
and on `e.repeat`. Don't steal Shift+D.

### 2.3 Run lifecycle and the live/staged rule

- **Prepare** (on `R R`, and once on first load if no run is prepared): `sentinel.reset()` → `relay reset` →
  `escalate` Hana's case (so L1 has finished long before step 5, as in the rehearsed pitch setup). Show a
  presenter-only "Ready" tick when: Sentinel snapshot received, Hana's case exists. Budget 5 s; anything that
  fails marks that lane **staged** for the run.
- Two lanes, each **live** or **staged** for the whole run: `sentinel` and `relay`. A lane starts live if the
  backend answered (Sentinel needs the backend; the relay also runs on the local engine with no backend, so it
  is live in local mode too). A lane flips to staged, for the rest of the run, the first time a call errors or
  times out. It never flips back until the next reset, so live and staged numbers never mix on screen.
- Timeouts: Sentinel reset 4 s, inject→incident visible 4 s, approve→`running` 3 s, fix→`done` 15 s;
  relay escalate 3 s, L1 verdict 25 s, approve applied 3 s, Nova fixed 30 s. On a timeout the step shows the
  staged end state at once (numbers are identical by construction: §3.6).
- One view model per lane, built either from live data (adapter) or from the staged timeline (pure function of
  ms since the build started). Views only read the view model, so they can't tell the difference.

### 2.4 The nine frames

Times are the first design's pace. **The speed pass (§2.4a) overrides the pace, captions and numbers in this
table**: the pitch is 6 minutes in all, the demo slot ~1:30–1:45.

| # | Name | Next does | Live UI region (1240) | Side (600) | Caption EN / AR | Tangible number | Live source → fallback |
|---|---|---|---|---|---|---|---|
| 0 | Watching (5 s) | – | Big "All clear", a live ticker strip of the last 8 event labels (`snapshot.ticker`, LTR tokens), a slow pulse | Number panel: **12,000** pilot lines · events/s | "Sentinel watches every service event, before anyone calls." / «سنتينل يراقب كل حدث في الخدمة قبل أن يتصل أحد.» | `12,000 pilot lines · {eps} events/s` / `12,000 خط ضمن التجربة · {eps} حدث/ث` | `snapshot.live.subscribers`, `eventsPerSecond` (one decimal) → 12,000 · 14.2 |
| 1 | Detect (12 s) | entering: `inject("esim")` | **Dot grid 24 × 13 = 312** fills in detection order (1.2 s ease-out) in danger colour. Above it: owner chip **Nova Mobile**, cohort line `Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B` (whatever the live incident's cohort label is), bar pair **18.0 % vs 2.0 %** (n = 1,733), "Detected in 0.4 s", linked change "5 min before the first failure" | Triangulation: Cell **Normal** · Cohort **High** · Line **Normal** → **Nova Mobile** | "One group fails, right after Nova changed its eSIM template." / «مجموعة واحدة تتعطل، مباشرة بعد تغيير نوفا لقالب الشريحة.» | `312 customers · 18.0% vs 2.0%` / `312 عميلًا · 18.0% مقابل 2.0%` | snapshot incident (`count`, `cohortComparison`, `triangulation`, `linkedChange.leadMs`, `detectionLatencyMs`) → staged constants |
| 2 | Guardrail (8 s) | **approve** the incident (`api.approve`) and go to 3 | The approval box, large: a bar of 312 against a marked **200 cap** line; three reason chips "Over the 200 cap", "Runs on Nova Mobile's systems", "Changes a partner's system"; a person card **Layla Al-Qahtani · L2** with the button **Approve and fix 312** (Next presses it, the button shows pressed) | Guardrail list (4 lines from `features/sentinel/Guardrails` wording): person approves anything big, risky or outside Soob; never "fixed" before verified; kill switch; privacy | "312 is over our 200 cap and runs on Nova's systems, so a person approves." / «312 فوق حدّنا البالغ 200 ويعمل على أنظمة نوفا، لذلك يوافق شخص.» | `312 > 200` | `remediation.needsApproval`, `approvalReasons` → staged |
| 3 | Fix at scale (12 s) | – | The same dot grid: dots turn **green** as `remediation.verified` rises (to **309**), **3 amber** ("to a person", masked lines `+966 5• ••• ••31` style from `humanQueue`). Below: the six tiles row, **0.4 s · 312 · 0 · 0 · 309 · SAR 2,036** (labels as the Sentinel page: "Customers affected", "Customer contacts", "Tickets", "Contacts avoided", "Value protected · assumes SAR 6.59 per avoided contact") | `PhoneFrame` with an SMS notification sliding in: sender "NovaMobile", body = `incident.notifications.fixed[locale]` (the real message, masked line); under the phone "Sent to 309 · AR 217 · EN 92" | "A fix counts only when the download completes. 309 verified, 3 go to a person." / «لا يُحتسب الإصلاح إلا بعد اكتمال التنزيل: 309 تم التحقق منها، و3 إلى موظف.» | `312 · 0 calls · 0 tickets · 309 fixed` / `312 · 0 اتصال · 0 تذكرة · 309 أُصلحت` | snapshot (`remediation`, `metrics`, `counters`, `notifications`) → staged 8 s curve |
| 4 | A customer still writes in (12 s) | – | Left: what L0 did, as 4 ticks appearing with the chat: "Understood Arabic", "Verified by SMS code", "Found the order from a description, no order number", "Opened a case with everything L1 needs" | `PhoneFrame` (caption "Customer's phone"): Hana's conversation replays (§2.6) and ends on the 4-step tracker at step 1 | "Some faults start with a customer. Hana writes in Arabic about her 5G eSIM." / «بعض الأعطال تبدأ من العميل: هناء تكتب بالعربية عن شريحتها 5G.» | `0 order numbers asked` / `بلا رقم طلب` | case from the prepare step (`data.chat.caseId`) → staged replay only (the replay is always scripted; see §2.6) |
| 5 | L1 investigates (15 s) | entering: `spawn(20, 5)` (flag, default on) | The 7 tool calls tick in one by one (one every ~1.2 s on screen, whatever the real `atMs` was, because the run finished during prepare): mono tool name, short args, the finding, a signal dot. Then the verdict card: **L1 verdict · 92 %**, owner **Nova Mobile**, and the comparison bars **Nova 0 of 23 · Rawabi 27 of 28 · Sahab 34 of 35** | Counter: "21 customers · 1 incident" grows from 1 as the 20 spawned cases group | "L1 checks like an engineer: seven checks, each with its evidence." / «L1 يفحص كمهندس: سبعة فحوصات، لكل منها دليلها.» | `7 checks · 92% · Nova 0 of 23` / `7 فحوصات · 92% · نوفا 0 من 23` | `useL1Run(caseId)` calls + verdict; case verdict for the comparison → staged copy of the Scenario 5 plan and findings |
| 6 | L2 approves (6 s) | **Next or A A**: `approve(caseId)` | The L2 decision card at console scale: the verdict sentence, owner, "21 customers", the **Approve and send** button with a large **A** key cap; first A arms ("Press A again"), second approves; then "Approved and sent · With Nova Mobile" stamp with Layla's name and time | Number panel: "1 approval → 21 customers told" | "A person approves the diagnosis: two key presses." / «شخص يوافق على التشخيص: ضغطتان.» | `A A · 1 approval → 21 customers` / `A A · موافقة واحدة ← 21 عميلًا` | `approve` result; if L1 isn't done yet, queue the approve and send it the moment the case reaches review (show "Approving as soon as L1 finishes") → staged stamp |
| 7 | Partner fixes, customer told (20 s) | – | Nova's side: the operator case card with its SLA timer and Nova Assist's MCP steps appearing as they happen (`thread[]`: picked up → confirmed → fix posted), then **Fixed in {n} s**. Small "Nova Assist · connected over MCP" chip | `PhoneFrame`: two Arabic updates arrive in Hana's chat (`ack` then `fixed` notification bodies), the tracker moves to **تم الإصلاح** | "Nova's own agent fixes it over MCP, and Hana is told in Arabic." / «وكيل نوفا يصلحها عبر MCP، وتصل هناء رسالة بالعربية.» | `Fixed in {n} s · 21 told` / `أُصلحت خلال {n} ث · وصل التحديث إلى 21` | `data.aggregatorCases`, `data.notifications` → staged 17 s timeline |
| 8 | At your scale (15 s) | Opens on **8.1M** (Zain-size, the pitch number); keys 1–3 switch to 250k / 2M / 8.1M; Next does nothing | Operator-size selector (segmented, 3 options, keys 1–3). For the chosen size, five big figures with count-up (600 ms): human contacts avoided / yr · SAR costs cut / yr · engineer hours freed / yr (FTE) · our fee / yr · return (×). Bridge line on top: "In our demo: 309 of 312 fixed before anyone called." | Number panel: "Fault contacts that never happen: {a} / yr" and the payback month; source note at the bottom (§5) in 22 px | "At your scale, from our money model's base case." / «على حجمكم، من الحالة الأساسية في نموذجنا المالي.» | `SAR 15.6M cut a year · 2.4×` (for the selected size) | `features/demo/scaleModel.ts` only |

Notes on the frames:

- **Step 1 dot grid**: 24 columns × 13 rows = exactly 312, 24 px dots, 8 px gaps. Fill order is a fixed
  permutation (seeded shuffle of 0..311 in the module, not `Math.random`). The 3 amber dots in step 3 are fixed
  indices (e.g. 41, 177, 268) in staged mode; in live mode the amber count comes from `remediation.escalated`
  (which dots doesn't matter). Under reduced motion: no fill animation, final state at once.
- **Step 2 → 3** is one action: the press on step 2 calls approve and advances; step 3 shows the run.
- **Steps 4–7 use Hana's case from prepare**, so A A never waits on L1 in practice. If the presenter jumps
  straight to step 6 within 11 s of a reset, the queued approve (§ step 6) covers it.
- **Spawn flag** (`?spawn=0` turns it off): with spawn off, the numbers read "1 approval → 1 customer"; keep the
  default **on** (tangible: one human decision, 21 customers told).
- The stage never shows a full phone number, an `ORD-` or `CR-` ID on the phone side, or a staff-only ID in large
  type. Case/incident IDs may appear small on the staff side (mono, 22 px).

### 2.4a Speed pass (after walk 1, 2026-12-08)

Walk 1 (`telethon-pitch/work/DEMO-FLOW-WALK-1.md`) found five defects; all are fixed and pinned in tests:

1. **Big numbers overlapped their labels** (312, 21, SAR 3.9M, 2.0×, 240k). Cause: `cn()` (tailwind-merge) dropped
   `leading-none` when a `text-[size]` class came after it, so a 140 px figure sat on an inherited 22 px line box.
   `BigNumber` and `Figure` now put `leading-none` after the size. The walk script checks every `[data-big-number]`
   against the label under it.
2. **Next seemed ignored** on step 5: the reveal window (9.4 s) outlasted the last visible change (8.4 s), so the
   settling press changed nothing. Every `revealMs` now ends on the frame's last visible change, and a press during a
   **live** Sentinel fix lands it on the engine's end state at once (`completeFix`: 309 verified, 3 to a person, AR 217 ·
   EN 92, valued at the run's own cost per contact); the stream catches up to the same numbers.
3. **Step 7 waited ~18 s** for Nova Assist. The frame now replays the agent at the stage's own pace (`PARTNER_PACE`:
   picked up 0.8 s, confirmed 2.0 s, fixed 3.2 s; reveal 3.7 s) with the engine's words and timestamps and "Fixed in
   17 s" (`AGENT_STEP_SECONDS`), and Hana's phone shows both Arabic updates (ack at once, fixed with the fix). The live
   agent finishes in the background (`pacedPartner` in `stagedRelay.ts`).
4. **Step 8** opens on the national operator (8.1M lines → **SAR 15.6M cut a year · 3.8×**); 1/2/3 switch; Next never
   cycles sizes.
5. **Captions** are ≤ 8 words in EN and AR, shown whole (no ellipsis), one tangible number per frame.

Pace: chat 0.7 s a bubble (replay ~6.5 s), L1's checks 0.6 s each (checks + verdict ~4.7 s), step 7 ~3.7 s.
**Review pass (2026-12-08).** Step 0's top line is "Live service monitoring" (not the incident); the counter reads
1/9 to 9/9; detection reads "Flagged in ≤ 1 s, before any call" (the live run's tick jitter, 0.4 to 1.0 s, never
shows); L1's checks are seven "check → result" rows in the stage's language with generic names (Order, Traces,
Logs, Our deploys, Metrics, Partner status, Runbook); step 7's chip says "21 customers wrote in" beside Nova's 23
released profiles. The stage is always light (it forces `data-theme="light"` while mounted). **Keep the pitch on
/demo:** /sentinel, /incidents and /overview have no staged fallback and show a reconnecting state if the backend
is down.

Auto-play dwell per frame (`autoPlay.ts`, from the frame's start): **5 · 10 · 7 · 11 · 10 · 9.5 · 6 (approve at 2) ·
7.5 s**, then step 8 is read (~15 s): steps 0–8 in ~81 s. `scripts/stage-walk.mjs` walks it at a normal clicking pace
and fails over 100 s.

| # | Caption EN | Caption AR | Number EN / AR |
|---|---|---|---|
| 0 | Sentinel watches every event before anyone calls. | سنتينل يراقب كل حدث قبل أي اتصال. | 12,000 pilot lines watched / 12,000 خط ضمن التجربة |
| 1 | One phone group fails after Nova's change. | مجموعة أجهزة واحدة تتعطل بعد تغيير نوفا. | 312 customers affected / 312 عميلًا متأثرًا |
| 2 | Over our 200 cap, so a person approves. | فوق حدّنا البالغ 200، لذلك يوافق شخص. | 312 > 200 |
| 3 | Counted fixed only once the download completes. | لا يُحتسب الإصلاح إلا بعد اكتمال التنزيل. | 309 fixed before anyone called / 309 أُصلحت قبل أي اتصال |
| 4 | Another fault, no alarm: Hana writes first. | عطل آخر بلا إنذار: هناء تكتب أولًا. | 0 order numbers asked / بلا رقم طلب |
| 5 | L1 runs seven checks, each with evidence. | L1 يجري سبعة فحوصات، لكل منها دليل. | 92% sure it's Nova Mobile / ثقة 92٪: الخلل لدى نوفا موبايل |
| 6 | One approval tells every customer in the group. | موافقة واحدة تُبلغ كل عملاء المجموعة. | 1 approval → 21 customers / موافقة واحدة ← 21 عميلًا |
| 7 | Nova's agent fixes it; Hana is told. | وكيل نوفا يصلحها، وتصل هناء رسالة. | Hand-off to fix: 17 s / من الإحالة إلى الإصلاح: 17 ث |
| 8 | At your scale, from our money model. | على حجمكم، من نموذجنا المالي. | SAR 15.6M cut a year · 3.8× |

### 2.5 Component and module plan (all new unless marked)

```
frontend/src/app/[lang]/(stage)/demo/page.tsx        page shell: pageTitle("demo"), <Suspense><DemoStage/></Suspense>
frontend/src/features/demo/
  DemoStage.tsx            the screen: artboard, top bar, caption bar, step switch
  StageFrame.tsx           1920×1080 scaler (ResizeObserver on window)
  StageNav.tsx             progress dots, Back/Next, step counter, source dot
  useStageKeys.ts          key map (§2.2), arm/disarm timers
  stageMachine.ts          pure reducer: {step, build, settled, armed, blank}; next/back/jump/reset/settle
  steps.ts                 step table: id, caption key, number key, builds count, entry action id
  lanes.ts                 live/staged lane state, timeouts, sticky fallback (pure + small hook)
  sentinelDriver.ts        prepare/reset/inject/approve + subscribe via createSentinelApi; adapter snapshot→SentinelView
  relayDriver.ts           reset/escalate/spawn/approve via useDemo; adapter DemoData→RelayView
  stagedSentinel.ts        deterministic SentinelView(tMs, phase) timeline (§3.6)
  stagedRelay.ts           deterministic RelayView(tMs, phase): chat replay, L1 calls, verdict, Nova steps, updates
  scaleModel.ts            the money module (§5)
  dotOrder.ts              seeded permutation of 312 + amber indices
  views/TitleStep.tsx, DetectStep.tsx, GuardrailStep.tsx, FixStep.tsx, ChatStep.tsx,
        InvestigateStep.tsx, ApproveStep.tsx, PartnerFixStep.tsx, ScaleStep.tsx
  views/DotGrid.tsx, BigNumber.tsx (count-up, tabular, reduced-motion aware), StagePhoneChat.tsx, SmsBanner.tsx
  *.test.ts(x) next to each
frontend/src/components/app/PhoneFrame.tsx (+ PhoneFrame.test.tsx)
frontend/src/messages/{en,ar}/demo.json                every stage string
frontend/scripts/stage-walk.mjs                        Playwright walk (exempt from the test rule)
docs/demo/STAGE-RUNBOOK.md                             how to run and present the stage
```

Animation: `motion` (already a dependency). Every animation has a reduced-motion path. No new dependencies.

### 2.6 The phone: `PhoneFrame` and the chat replay

**`components/app/PhoneFrame.tsx`**

```ts
interface PhoneFrameProps {
  children: React.ReactNode;
  /** "md": no frame below md (the page renders exactly as today); "always": the stage. */
  frameFrom?: "md" | "always";            // default "md"
  /** Small caption under the device, e.g. t("common", "phone.caption") = "Customer's phone". */
  caption?: string;
  /** Extra classes for the outer wrapper (the stage sizes it). */
  className?: string;
}
```

- Device: screen 390 × 844 logical; bezel 12 px ink, outer radius 56 px, screen radius 44 px, `overflow: hidden`;
  dynamic island 126 × 37 pill, 11 px from the top; home indicator 134 × 5 px, 8 px from the bottom.
- Status bar 47 px: time (Asia/Riyadh, `HH:mm`, from `useNow`, rendered after mount to avoid a hydration
  mismatch), then signal bars, "5G", battery. Follows `dir` (RTL puts the time on the right, as iOS does in Arabic).
  Decorative parts are `aria-hidden`.
- Safe areas: the screen sets `--safe-top: 47px` and `--safe-bottom: 34px` and pads its content by them;
  anything inside that uses `env(safe-area-inset-bottom)` keeps working (it is 0 on desktop).
- Size on `/chat`: `height: min(892px, calc(100dvh - var(--presenter-h) - 4.5rem)); aspect-ratio: 414 / 892`,
  content reflows (no CSS transform, so the caret and focus stay right). On the stage: 600-wide side column,
  device ~ 360 × 776 artboard px.
- Backdrop on `/chat` (md+): full-height soft radial gradient on the canvas tokens, the device centred, the
  caption 16 px under it in `text-fg-muted`. Below md: **no wrapper at all** (render `children` only), so the
  phone-sized chat stays exactly as today.

**`/[lang]/chat`** (edit `app/[lang]/(customer)/chat/page.tsx`): wrap `<ChatScreen />` in
`<PhoneFrame frameFrom="md" caption=…>`. In `features/chat/ChatScreen.tsx` change only the root sizing: keep
`h-[calc(100dvh-var(--presenter-h))]` below md and use `md:h-full md:max-w-none md:border-x-0` inside the frame.
Tests: ChatScreen tests stay green; add a PhoneFrame test that the frame markup only exists in the md variant
(jsdom has no media queries: assert the `hidden md:flex` structure and that `frameFrom="always"` renders the frame).

**Stage chat replay (`StagePhoneChat.tsx`)**: always scripted, because the live chat is the customer's own scoped
view and the stage follows the staff view. It reuses `MessageBubble` / `UpdateBubble` / `StatusTracker` from
`features/chat` so it looks exactly like the product. Script (Arabic, 0.7 s per bubble since the speed pass, typing dots between):

1. L0 `l0.greeting` · 2. Hana: «الشريحة الإلكترونية ما تنزل» · 3. L0 `l0.askPhone` · 4. Hana: the masked number
`05• ••• ••31` (never the full number on stage) · 5. L0 `l0.codeSent` with the masked number, then an OTP field
filling `••••••` and `l0.verified` · 6. L0 `l0.foundOne` with the order card (label from
`data.orders["ORD-77812"].plainLabel`, never the ID) and Hana's tap on هذا هو · 7. L0 `l0.escalatedAr` + tracker.

In step 7 the same phone appends the two real update bodies from `data.notifications` for Hana's case (staged:
the Scenario 5 `ack` and `fixed` templates from `scenarios[5]`, Arabic), and the tracker reaches تم الإصلاح.
The step 3 phone shows an SMS banner instead (sender "NovaMobile", the Sentinel message), a different moment of
the same story.

### 2.7 Edits outside `features/demo` (A owns these)

| File | Change |
|---|---|
| `frontend/src/components/app/AppProviders.tsx` (+ test) | On `/xx/demo` don't mount the `Toaster` ("Approved and sent" toasts would cover the artboard). Staff audience stays (the path isn't `/chat`) |
| `frontend/src/i18n/messages.ts` (+ `messages.test.ts` if it lists namespaces) | Register the `demo` namespace (EN + AR) |
| `frontend/src/messages/{en,ar}/common.json` | `pageTitle.demo` ("Demo flow" / «مسار العرض»), `phone.caption` ("Customer's phone" / «جوال العميل»), status-bar labels for screen readers if any |
| `frontend/src/app/[lang]/(customer)/chat/page.tsx` | PhoneFrame wrap (§2.6) |
| `frontend/src/features/chat/ChatScreen.tsx` (+ test) | Root sizing only (§2.6) |

---

## 3. Builder B: Sentinel and Incidents history, wording

### 3.1 Principle

The live engine is not touched for the history: it is a **front-end sample module** (like
`data/overviewHistory.ts`), anchored to the snapshot clock, labelled "Last 7 days · sample" and never added to
today's live tiles. Today's tiles keep their meaning ("today, live"), so **312 · 0 · 0 · 309** still lands on a
fresh reset. The engine's counts, reset and `test_t6_healthy_control_and_background_open_no_precases` stay green.

### 3.2 `frontend/src/features/sentinel/history.ts` (new, pure)

```ts
export interface PastIncident {
  id: string;                    // "SEN-1207-0041" style (≤ 6 contiguous digits)
  daysAgo: 1 | 2 | 3 | 4 | 5 | 6 | 7;   // never 0: today belongs to the live engine
  ruleId: RuleId;                // only rules the engine has: INV-01, INV-02, INV-04, INV-05, SIL-01
  title: Localized;
  owner: SentinelOwner;          // "soob" | "aggregator"
  ownerAggregatorId?: "nova" | "rawabi" | "sahab";
  cohort: string;                // LTR tokens, rendered in <bdi dir="ltr">
  affected: number;
  verified: number;
  toPerson: number;              // verified + toPerson === affected
  contactsBeforeFix: number;     // contacts from verified customers before the fix reached them
  detectionLatencyMs: number;
  fixMinutes: number;            // openedAt → finishedAt
  playbooks: PlaybookId[];
  approval: { kind: "auto" } | { kind: "person"; by: "layla" | "majed" };  // people that exist in fixtures
}
export const PAST_INCIDENTS: readonly PastIncident[];
export const LONE_PRECASES_BY_DAY: readonly number[];   // 7 values, oldest first: single pre-cases fixed on their own
export function contactsAvoided(i: PastIncident): number;            // verified - contactsBeforeFix
export function sarProtected(i: PastIncident, costPerContactSar: number): number;  // contactsAvoided × cost (the live tile's rule)
export function historyTotals(list, costPerContactSar): { incidents; affected; verified; toPerson;
  contactsAvoided; sarProtected; medianLatencyMs; lonePrecases; customersFound };
export function customersFoundByDay(list): number[];  // 7 values, oldest first, for the sparkline
export function occurredAt(i: PastIncident, now: number): number;    // deterministic hour per id, relative to now
```

The data (today is Tuesday 8 Dec; Sunday busiest, Friday quietest; guardrails respected: Soob and ≤ 200 →
auto; anything on a partner's systems → a person approves; the SAR 20 credit is medium risk → a person):

| id | days ago | rule | title (EN) | owner | cohort | affected | verified | to a person | contacts before fix | latency | fix | approval |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SEN-1207-0041 | 1 (Mon) | INV-02 | Orders completed on Rawabi Postpaid 175, but lines not provisioned | Rawabi Connect | `RWB-POST-175` | 46 | 45 | 1 | 2 | 620 ms | 12 min | Majed |
| SEN-1207-0038 | 1 (Mon) | INV-01 | Payments captured via mada · PSP-1, but no order created | Soob | `mada · PSP-1` | 9 | 9 | 0 | 0 | 310 ms | 2 min | auto |
| SEN-1206-0033 | 2 (Sun) | INV-04 | eSIM downloads failing on iPhone 16 with SM-DP+ pool A profiles | Sahab Telecom | `iPhone 16 · iOS 26.6 · SM-DP+ pool A` | 23 | 22 | 1 | 1 | 440 ms | 14 min | Layla |
| SEN-1206-0029 | 2 (Sun) | SIL-01 | Paying for data but no data sessions on Sahab Data 25 GB lines | Sahab Telecom | `SHB-DATA-25G · HSS profile 7` | 58 | 56 | 2 | 3 | 3.9 s | 26 min | Majed (with the SAR 20 credit) |
| SEN-1205-0024 | 3 (Sat) | INV-05 | eSIMs installed on Galaxy S25 with SM-DP+ pool A profiles, but lines not enabled | Nova Mobile | `Galaxy S25 · One UI 8.5 · SM-DP+ pool A` | 17 | 17 | 0 | 0 | 510 ms | 7 min | Layla |
| SEN-1203-0017 | 5 (Thu) | INV-02 | Orders completed on Nova Data 10 GB, but lines not provisioned | Nova Mobile | `NVA-DATA-10G` | 31 | 30 | 1 | 1 | 580 ms | 9 min | Majed |
| SEN-1202-0012 | 6 (Wed) | INV-01 | Payments captured via SADAD, but no order created | Soob | `SADAD` | 14 | 14 | 0 | 0 | 290 ms | 2 min | auto |
| SEN-1201-0008 | 7 (Tue) | INV-04 | eSIM downloads failing on Galaxy A36 5G with SM-DP+ pool B profiles | Rawabi Connect | `Galaxy A36 5G · SM-DP+ pool B` | 12 | 11 | 1 | 0 | 470 ms | 12 min | Layla |

Lone pre-cases fixed on their own, oldest first (Tue → Mon): **21, 18, 24, 11, 19, 27, 23** (143).

Totals the tests pin: **8 incidents · 210 affected · 204 verified · 6 to a person · 7 contacts before a fix ·
197 contacts avoided · SAR 1,298 at SAR 6.59** (follows `assumptions.costPerContactSar`; at SAR 11 it is SAR 2,167) ·
median detection **0.5 s** (median of the 8 latencies: (470 + 510) / 2 = 490 ms) · customers found per day (oldest first)
**33, 32, 55, 11, 36, 108, 78** (353). Arabic titles: write them in the engine's own phrasing
(`backend/app/sentinel/incidents.py` lines 220–247, after S-6/S-7) so history and live read alike. Products and
APN names follow the spec's catalogue (§2.2 of the seed spec). Real brands appear only as a dimension (mada,
SADAD, iPhone, Galaxy), never as the owner or cause.

### 3.3 Sentinel page layout (`SentinelScreen.tsx` and new components)

At 1440 × 900, idle, everything below is above the fold except the playbooks row:

```
Sentinel                                         [Synthetic replay]  12,000 pilot lines watched  ● Live · 13.4 events/s
TODAY · LIVE
[ 0.x s ][ 312 ][ 0 ][ 0 ][ 309 ][ SAR 2,036 ]          (CounterTiles unchanged, one eyebrow added)
┌ Live events ───────────┐ ┌ ✓ All clear today · 0 pre-cases open ··················· compact, 56 px ┐
│ ticker                 │ ├ CAUGHT AND FIXED EARLIER · LAST 7 DAYS [Sample] ───────────────────────┤
│                        │ │ 8 incidents · 210 customers · 204 verified · 6 to a person · median 0.5 s │
├ Incidents (live) ──────┤ │ ▁▂▃▁▂█▆  customers found per day, oldest first                           │
│ (none yet)             │ │ Mon  Rawabi Connect  Orders completed on Rawabi Postpaid 175…  46 · 45 ✓ · 1 → person · 12 min · Majed │
├ Needs a person ────────┤ │ Mon  Soob            Payments captured via mada · PSP-1…        9 ·  9 ✓ · auto · 2 min │
│                        │ │ … 8 rows, newest first; SAR protected per row at the end side │
└────────────────────────┘ └──────────────────────────────────────────────────────────────────────────┘
Playbooks …                                     Guardrails …
```

- **New `features/sentinel/AllClearCompact.tsx`**: one row, shield icon, "All clear today · {precases} pre-cases"
  (handled-alone wording kept from `allClear.bodyStandalone`). Replaces the `min-h-96` `AllClear` card.
- **New `features/sentinel/HistoryPanel.tsx`**: the 7-day header with totals and `SampleTag`
  (read-only import from `features/overview/SampleTag.tsx`), a 7-point sparkline (reuse the look of
  `features/overview/TileTrend.tsx` by import, or `features/console/Sparkline.tsx`; don't edit either), and
  `PastIncidentRow`s (new file, or inside the panel file with its test). Each row: day word ("Yesterday",
  "2 days ago": no clock words, spec principle 9), owner chip (`SentinelOwnerChip`), title, affected ·
  verified ✓ · to a person, fix time, approval ("Auto" / approver's name from `people`), SAR protected.
- **Placement**: with no incident selected, the right column is `AllClearCompact` + `HistoryPanel`. With a live
  incident selected, the right column is `IncidentDetail` as today and `HistoryPanel` moves to a full-width row
  under the main grid (above Playbooks), so the stage beats never move.
- **`CounterTiles`**: add the eyebrow "Today · live" / «اليوم · مباشر» above the tiles. Values, order and
  labels unchanged.
- **Local mode** (no backend): keep the "Sentinel runs on the CaseRelay server" panel but compact, and show the
  `HistoryPanel` under it with `now = Date.now()` and cost SAR 6.59, so the page is never empty.

### 3.4 Incidents page

`features/incidents/IncidentsScreen.tsx`: under the relay incidents table, a section **"Found by Sentinel ·
last 7 days"** with the same `HistoryPanel` in a compact variant (totals + 8 rows, no sparkline needed) and an
"Open Sentinel" link. With no relay incidents, the empty state becomes compact (one line) and the Sentinel
section still shows. New strings in `incident.json`. Relay and Sentinel customer counts are never summed.

### 3.5 Wording items S-1…S-8 (counts must not move)

`uv run pytest tests/sentinel` after each item; `test_engine.py:419-426` (309 / 3 / 309 told) and
`test_t6_healthy_control_and_background_open_no_precases` must stay green. **Change label strings only; keep
every tuple's length and order** (`MODELS` 6 entries with the defect model first, `NON_PIXEL` 5, each
`FIRMWARE` tuple the same length as today, route and APN constants 1:1), because `rng.choice` over a tuple of a
different length shifts the random stream and can move the 309 + 3 split.

| Item | Do | Files |
|---|---|---|
| S-1 MUST | "pilot lines" everywhere; "Synthetic replay" / «إعادة تشغيل اصطناعية» chip in the Sentinel header | `messages/{en,ar}/sentinel.json` (`live.watching`, `allClear.*`), `messages/{en,ar}/overview.json` (`clear`), `LiveBadge.tsx`, `SentinelScreen.tsx` |
| S-2 MUST | Fleet labels (Dec 2026): `Galaxy A56 5G` (defect model, builds `A566BXXS6CZK2`, `A566BXXS6CZJ1`), `iPhone 17` (`iOS 27.1`, `iOS 27.2`), `iPhone 16` (`iOS 26.6`, `iOS 27.1`), `Galaxy S25` (`One UI 8.5`), `Galaxy A36 5G` (`One UI 8.0`, `One UI 8.5`), `Redmi Note 15 Pro` (`HyperOS 2.0`, `HyperOS 3.0`). Rename `NON_PIXEL` → `OTHER_MODELS`. Defect cohort **Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B**, siblings the same model on CZJ1, the same build on pool A | `backend/app/sentinel/generator.py:38-47,173-190`, `cohorts.py`, `invariants.py` docstring, sentinel tests, `frontend/src/test/sentinelFixture.ts`, sentinel `*.test.tsx` that quote the label, `types.ts` comments |
| S-3 MUST | Vendor wording "SM-DP+ pool A/B" (ticker token "pool B"); change `NM-CHG-2026-0877`, "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B", still 5 min before | `generator.py:480-492`, `incidents.py:224-235` |
| S-4 stretch | Deploy version from the inject date `2026.12.<dd>-r3 (build 4127)` | `generator.py:420-432` |
| S-5 MUST | SMS in formal MSA with the brand sign-off (example in spec §3.8), preview header `From: NovaMobile · 2 SMS parts · AR`, ETA rounded up to :00 / :30 | `notifications.py:28-94`, `NotificationPreview.tsx`, `sentinel.json` |
| S-6 MUST | Arabic agreement: 1 «يوم واحد», 2 «يومين», 3–10 «أيام», 11+ «يومًا»; «لا توجد أي جلسة بيانات», «لم يُنشأ طلب خلال 60 ثانية», «312 عميلًا» | `incidents.py:184-199,254-279` |
| S-7 MUST | Payment routes `mada · PSP-1`, `Apple Pay · PSP-1`, `Card · PSP-2` (planted), `stc bank · PSP-1`, `SADAD`; title "Card payments via PSP-2 captured, no order created" (§1.1/§2.7 of the spec; ignore §3.8's "Apple Pay (PSP-2)", which rev 2 overruled: no real brand in an incident title). Keep 3 route constants for the draws | `generator.py:50`, `cohorts.py:276`, `incidents.py:212-221,256` |
| S-8 stretch | "Rawabi Data 100 GB lines on HSS APN profile 14", silent charges 138.00 | `generator.py` plans/APN, `incidents.py:240-294` |

B also updates `docs/sentinel/DEMO-RUNBOOK.md` §4 with the new on-screen words (labels only; numbers unchanged).

### 3.6 Constants the stage's staged fallback uses (A copies them; B must not change their values)

312 affected · n = 1,733 · 18.0 % vs 2.0 % · cap 200 · 309 verified · 3 to a person · fix ~8 s · detection
"0.4 s" (the Overview wireframe's rehearsed value) · lead 5 min · SAR 6.59 per avoided contact → SAR 2,036 ·
SMS AR 217 · EN 92 · 12,000 pilot lines · L1 92 % · Nova 0 of 23 · Rawabi 27 of 28 · Sahab 34 of 35 · 7 checks ·
Nova fix 17 s · 21 customers with spawn. The cohort label in the fallback is the **post-S-2** text
`Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B` and the linked change the post-S-3 text; if B's S-2/S-3 are not
merged by the end, A switches the two fallback strings back to today's (`Pixel 9a · A15-2412 · vendor B`) in the
integration commit (§7).

---

## 4. Labels that change (for the pitch script owner)

| Where on screen | Today | After this build | Quoted in |
|---|---|---|---|
| Sentinel header / LiveBadge | "12,000 subscribers watched" | "12,000 pilot lines watched" (AR «12,000 خط ضمن التجربة») + "Synthetic replay" chip | PITCH-SCRIPT 2:40 on-screen column, QA-PREP line 103 |
| Sentinel idle card | "All clear. 12,000 subscribers watched, 0 pre-cases." (big card) | Compact "All clear today · 0 pre-cases" + "Caught and fixed earlier · last 7 days" (8 incidents, 210 customers) | PITCH-SCRIPT 2:40, DEMO-RUNBOOK 4.1 row 0:00 |
| Sentinel tiles | six tiles | same six, with eyebrow "Today · live" | DEMO-RUNBOOK 4.1 |
| Overview Sentinel lane | "All clear · 12,000 lines watched" | "All clear · 12,000 pilot lines watched" | OVERVIEW.md wireframe |
| eSIM incident title | "eSIM downloads failing on Pixel 9a (A15-2412) with vendor B profiles" | "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles" | PITCH-SCRIPT 2:48 (screen and spoken line: "Galaxy A56 phones on Nova's pool B profiles"), DEMO-RUNBOOK 4.1, QA-PREP 85–86, deck slide 10 crop |
| eSIM cohort row | "Pixel 9a · A15-2412 · vendor B" | "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B" | as above |
| Linked change | "Nova Mobile changed the SM-DP+ profile template for vendor B eSIMs · 5m before" | "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B · 5m before" | DEMO-RUNBOOK 4.1, QA-PREP 85 |
| Sentinel SMS preview | current Arabic/English body | formal MSA body with «نوفا موبايل» sign-off, header "From: NovaMobile · 2 SMS parts · AR" | DEMO-RUNBOOK 4.1 (Customer messages) |
| Payment incident (Q&A) | "Payments captured on gateway route B, but no order created" | "Card payments via PSP-2 captured, no order created" | DEMO-RUNBOOK 4.3, QA-PREP |
| Payment deploy (stretch S-4) | "soob-orders deployed version 2026.12.09-1" | "soob-orders 2026.12.<dd>-r3 (build 4127)" | DEMO-RUNBOOK 4.3 |
| Silent incident (stretch S-8) | "…on Data-XL lines with apn-v14" | "…on Rawabi Data 100 GB lines on HSS APN profile 14" | DEMO-RUNBOOK 4.3 |
| Incidents page | relay incidents only | + "Found by Sentinel · last 7 days" | none |
| `/chat` on a laptop or projector | full-height column | the chat inside a phone, "Customer's phone" caption | DEMO-RUNBOOK §2 (no DevTools device mode needed any more) |
| New | – | `/en/demo`, `/ar/demo` stage (9 frames) | new STAGE-RUNBOOK.md; PITCH-SCRIPT 05 Demo if the team switches to the stage |

**Unchanged:** 312, 309, 3, 1,733, 18.0 % vs 2.0 %, 200 cap, 0 contacts, 0 tickets, SAR 2,036 (at SAR 6.59),
37, 412, 405, 7, 761, 751, SAR 4,949, 92 %, Nova 0 of 23, A A, ~17 s Nova fix, every money number.

---

## 5. Money module: `frontend/src/features/demo/scaleModel.ts` (A owns)

Source: `PYTHONIOENCODING=utf-8 python C:/Users/ajlan/Projects/telethon-pitch/roi_model_v2.py` (v2.2, source
audit rev 7) with **price card v4** (`PRICE_CARD="v4"`: SAR 0.50 a line a year for MNOs, 0.65 for MVNOs, floor 180k), **base case**, run 2026-12-08. Copy exactly these values; the test pins them. If the model is
re-run and changes, change this table and the module together.

| Field (per year, base) | Soob-type platform, 250k lines | Mid-size MVNO, 2M lines | Zain-KSA size, 8.1M lines | Model row |
|---|---|---|---|---|
| `lines` | 250,000 | 2,000,000 | 8,100,000 | §2 "lines" (Zain KSA [F:R01]) |
| `humanContactsBefore` | 250,000 | 3,000,000 | 12,150,000 | "human contacts per year, before" |
| `humanContactsAvoided` | 51,560 | 596,544 | 2,364,682 | "= human contacts avoided" |
| `faultContactsPrevented` (Sentinel, a) | 20,000 | 240,000 | 972,000 | "(a) fault contacts Sentinel removes" |
| `customersFixedBeforeCalling` | 68,966 | 827,586 | 3,351,724 | "customers fixed/told before calling" |
| `engineerHoursFreed` | 3,175 | 38,455 | 156,565 | "(d) engineer hours freed (capacity)" |
| `engineerFteFreed` | 1.7 | 20.0 | 81.5 | "= FTE freed (capacity)" |
| `fewerContactsSar` (a+b+c) | 272k | 3.11M | 12.24M | "= FEWER CONTACTS" |
| `engineerTimeSar` (d) | 67k | 817k | 3.33M | "(d) engineer time, 25% of hours as cash" |
| `costsCutSar` | **340k** | **3.93M** | **15.57M** | "= COSTS CUT (a+b+c+d)" |
| `feeSar` (not shown on stage) | 180k (floor) | 1.30M | 4.05M | "buyer pays: total" |
| `pricePerLineSar` (shown on stage) | 0.65 | 0.65 | 0.50 | price card v4, core + L0 |
| `netSar` | 160k | 2.63M | 11.52M | "NET TO BUYER" |
| `roi` (steady state) | **1.9×** | **3.0×** | **3.8×** | "ROI steady state (costs cut / fees)" |
| `roi3yr` (incl. setup and ramp) | 0.7× | 2.0× | 2.4× | "3-YEAR ROI incl. setup and ramp" |
| `paybackMonth` | > 60 | 14 | 15 | "payback from contract signature, month" |
| `revenueProtectedSar` (separate, not in ROI) | 187k | 2.00M | 12.09M | "(f) REVENUE PROTECTED" |
| `cfoCase` (public pessimistic) | 199k cut · 1.1× | 2.26M cut · 1.7× | 8.87M cut · 2.2× | §3 "CFO case" |

Store full values (e.g. `costsCutSar: 15_570_000`) and format for display: EN "SAR 15.6M", AR «15.6 مليون ر.س»;
Western digits. The stage shows, per size: human contacts avoided, costs cut, engineer hours freed (with FTE),
the price per line (with "less than one agent minute (SAR 0.82)"; never the total fee), return ×; the number panel shows fault contacts prevented and the payback month. The source note under
step 8 (EN/AR in `demo.json`), 22 px:

> Money model v2.2, price card v4, base case · SAR 6.59 per avoided contact · details in the appendix

(One line since the 2026-12-08 review: seven lines of citations can't be read in 15 s, and the stage names no
real operator. The full sourcing, [F:C15] [A] [F:R01] and the CFO case, lives in the appendix.) Above it, one line
on what it plugs into: "Reads your existing events and ticket system · runs in your cloud · partners connect over
MCP". The return is labelled **steady-state**, the payback **incl. setup & ramp**, and the fault contacts read as
the subset Sentinel stops of the human contacts avoided.

Do not quote the demo's own SAR tile as money: model §6 says the tile's "contacts avoided" counts every fixed
customer as a call (an upper bound). Step 8's bridge line therefore says "309 of 312 fixed before anyone called",
not a SAR figure.

Tests (`scaleModel.test.ts`): every value above; `roi ≈ costsCut / fee` to one decimal; `costsCut ≈ fewerContacts
+ engineerTime` within rounding; the three sizes ordered by lines; the default selection is the last (Zain-size).

---

## 6. File ownership

**Builder A owns** (creates or edits; nobody else touches them):

- `frontend/src/app/[lang]/(stage)/**` (new)
- `frontend/src/features/demo/**` (new, with tests)
- `frontend/src/components/app/PhoneFrame.tsx`, `PhoneFrame.test.tsx` (new)
- `frontend/src/components/app/AppProviders.tsx`, `AppProviders.test.tsx`
- `frontend/src/app/[lang]/(customer)/chat/page.tsx`
- `frontend/src/features/chat/**` (only `ChatScreen.tsx` / `ChatScreen.test.tsx` are expected to change)
- `frontend/src/i18n/messages.ts`, `frontend/src/i18n/messages.test.ts`
- `frontend/src/messages/{en,ar}/demo.json` (new), `frontend/src/messages/{en,ar}/common.json`, `.../chat.json`
- `frontend/scripts/stage-walk.mjs` (new)
- `docs/demo/STAGE-RUNBOOK.md` (new), `docs/demo/shots/**` if screenshots are kept

**Builder B owns**:

- `frontend/src/features/sentinel/**` (all components, tests, `history.ts`, `types.ts` comments)
- `frontend/src/features/incidents/**`
- `frontend/src/test/sentinelFixture.ts`
- `frontend/src/messages/{en,ar}/sentinel.json`, `.../incident.json`, `.../overview.json`
- `frontend/src/features/overview/*.test.tsx` **only** where an S-1 string change breaks an assertion
- `backend/app/sentinel/**`, `backend/tests/sentinel/**`
- `docs/sentinel/DEMO-RUNBOOK.md`, `docs/sentinel/DESIGN.md` (label mentions only)

**Shared, read-only for both** (import, never edit): `store/demo.ts`, `data/**`, `lib/**`, `components/ui/**`,
`components/domain/**`, `features/console/**`, `features/overview/*` (non-test), `features/aggregator/**`,
`components/app/PresenterBar.tsx`, `StaffShell.tsx`, `i18n/*` except `messages.ts`, `backend/app/**` except
`sentinel/`, `.github/test-exempt.txt`, `package.json`, `package-lock.json`, `next.config.ts`.

**Cross-builder contract** (A imports from B's folder): B keeps these exports and signatures unchanged:
`createSentinelApi`, `SentinelApi`, `InjectReply` (`sentinelApi.ts`); every type in `types.ts`;
`formatLatency`, `formatSar` (`format.ts`). B may add exports. A must not import B's new history or panels.

`docs/demo/DEMO-FLOW.md` (this file): the design lead's. Builders don't edit it; deviations go in their final
summary.

---

## 7. Build order and checkpoints

Both start at the commit that adds this file. **A** works in this worktree
(`C:/Users/ajlan/Projects/telethon-demo`, branch `ajlan/demo-ready`). **B** works in a sibling worktree, because
two `next dev` servers can't share one folder's `.next`:

```bash
git -C C:/Users/ajlan/Projects/telethon-demo worktree add C:/Users/ajlan/Projects/telethon-demo-b -b ajlan/demo-history ajlan/demo-ready
cd C:/Users/ajlan/Projects/telethon-demo-b/frontend && export PATH="/c/Users/ajlan/tools/node22:$PATH" && npm ci
cd ../backend && uv sync
```

At the end the orchestrator merges `ajlan/demo-history` into `ajlan/demo-ready` (disjoint files, no conflicts
expected). If the orchestrator keeps both builders in one worktree instead, only A runs `next dev`, and B checks
its pages on A's front end while running its own backend on 8720 for pytest-free manual checks.

**A's checkpoints** (one commit each): A1 `PhoneFrame` + `/chat` wrap + ChatScreen sizing · A2 `scaleModel` +
`demo.json` skeleton + namespace + page title · A3 `stageMachine` + `useStageKeys` + `StageFrame`/`StageNav` +
`DemoStage` with placeholder frames · A4 staged timelines (`stagedSentinel`, `stagedRelay`, `dotOrder`) and steps
0–3 views · A5 steps 4–8 views · A6 live drivers + lanes + adapters · A7 AppProviders toaster rule, `stage-walk.mjs`,
`STAGE-RUNBOOK.md`.

**B's checkpoints**: B1 `history.ts` + tests · B2 `AllClearCompact` + `HistoryPanel` + Sentinel layout + tiles
eyebrow · B3 Incidents section · B4 S-1 · B5 S-2 + S-3 (backend + fixtures + tests, run the full sentinel suite) ·
B6 S-5 + S-6 · B7 S-7 · B8 runbook labels · B9 stretch S-4, S-8.

**Integration (orchestrator or A, after both merge)**: confirm the staged fallback cohort/change strings match the
live labels; run everything in §9 on the merged branch.

---

## 8. Servers

Git Bash; use `127.0.0.1` for curl. Front end must be started **after** the backend port is final
(`NEXT_PUBLIC_*` is baked at build time).

```bash
# Builder A: backend 8710, front end 3710 (this worktree)
cd C:/Users/ajlan/Projects/telethon-demo/backend
STREAM_MAX_SECONDS=1800 FRONTEND_ORIGIN=http://localhost:3710,http://127.0.0.1:3710 \
  uv run uvicorn app.main:app --port 8710 --timeout-graceful-shutdown 1
cd C:/Users/ajlan/Projects/telethon-demo/frontend && export PATH="/c/Users/ajlan/tools/node22:$PATH"
NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8710 npx next dev -p 3710
# offline check of the fallback: a second front end build with no API URL, same port after stopping the first:
npx next dev -p 3710            # local mode: relay on the browser engine, Sentinel staged

# Builder B: backend 8720, front end 3720 (worktree telethon-demo-b)
cd C:/Users/ajlan/Projects/telethon-demo-b/backend
STREAM_MAX_SECONDS=1800 FRONTEND_ORIGIN=http://localhost:3720,http://127.0.0.1:3720 \
  uv run uvicorn app.main:app --port 8720 --timeout-graceful-shutdown 1
cd C:/Users/ajlan/Projects/telethon-demo-b/frontend && export PATH="/c/Users/ajlan/tools/node22:$PATH"
NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8720 npx next dev -p 3720
```

Health: `curl -s http://127.0.0.1:8710/api/health`. Stop what you started before finishing:

```bash
for p in 3710 8710; do   # B: 3720 8720
  pid=$(netstat -ano | grep -E "[:.]$p[[:space:]].*LISTENING" | awk '{print $NF}' | head -1)
  [ -n "$pid" ] && taskkill //PID "$pid" //T //F
done
```

Run uvicorn without `--reload`. Never use the reserved ports listed in §0.

---

## 9. Acceptance

**A (stage)**

1. `/en/demo` and `/ar/demo` at 1920 × 1080 and 1366 × 768 (Playwright `stage-walk.mjs`, screenshot per step):
   no scrollbars, nothing clipped, smallest text ≥ 15 px at 1366, RTL mirrored, digits Western.
2. Live run (backend 8710), from `R R`: step 1 shows 312 and 18.0 % vs 2.0 %; step 3 ends at 309 green + 3 amber
   and tiles 312 · 0 · 0 · 309 · SAR 2,036; step 6 approve is accepted; step 7 shows Nova's fix within 30 s and
   two Arabic updates in the phone. Then `/en/sentinel` shows the same incident fixed (it was real).
3. Backend stopped mid-run, and a run with no API URL at all: every step still plays, same numbers, no error
   toast, no spinner longer than the timeout; the presenter-only dot turns grey.
4. Keys: → / PageDown / Space / Enter / Next advance; first press during an animation settles it; ← / PageUp /
   Back; R R resets within 5 s; A A on step 6; `.` blanks; Shift+D still toggles the presenter bar.
5. `/en/chat` and `/ar/chat` at 1440 × 900 show the phone with "Customer's phone"; at 390 × 844 exactly today's
   layout; the full rehearsal path (message, phone, OTP, order, case) still works inside the frame.
6. The phone never shows a full phone number, an `ORD-` or `CR-` ID.

**B (history and wording)**

1. Fresh reset, `/en/sentinel` at 1440 × 900: tiles at their zero state with "Today · live"; compact all-clear;
   "Caught and fixed earlier · last 7 days" with the totals of §3.2 and at least 4 rows visible above the fold.
2. 2 eSIM → Approve and fix 312: tiles **312 · 0 · 0 · 309 · SAR 2,036**, Fixed · 3 with a person; the history
   totals don't change; the full Q&A script still reads 761 · 0 · 0 · 751 · SAR 4,949.
3. `/en/incidents` shows the Sentinel section; Arabic pages read naturally (S-6), RTL correct.
4. Local mode `/en/sentinel` shows the history under the compact server notice.
5. `uv run pytest` (whole backend) green, including `test_engine.py` 309/3 and the T6 zero-pre-case test.

**Both** (each on its own branch, and again after the merge):

```bash
cd frontend && export PATH="/c/Users/ajlan/tools/node22:$PATH"
npm test && npm run typecheck && npm run lint && npx prettier --check --end-of-line auto .
NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8710 npm run build      # B: 8720
cd ../backend && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd .. && python scripts/check_component_tests.py --base origin/main
```

(`contentExport`/`engineStory` may fail locally on CRLF only; nothing in this build touches them.)
