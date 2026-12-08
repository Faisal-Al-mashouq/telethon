# Design decisions

The calls made while building the CaseRelay UI without the team in the room, with the reason for
each. Newest at the bottom of each section. Change any of them; this file says why they exist.

## Process

- **No discovery interview.** The Impeccable `teach` interview was replaced by the handover brief,
  because the owner asked us to proceed without questions. PRODUCT.md is written from the brief.
- **Skills.** Emil Kowalski's skills (`prototype`, `break-ui`, `choreograph`,
  `find-animation-opportunities`, `review-animations`, `remove-animations`,
  `animation-performance`, `learn-taste`, `pick-ui-library`) were missing from `.claude/skills/`
  and were added. "Better UI" is the `make-interfaces-feel-better` skill, which was already
  installed; the Phase 4 pass maps to it.
- **Seed.** The demo world is pinned (`seed: none (pinned)`): the fixtures are hand-written so the
  Scenario 5 story plays the same way every time.

## Stack

- **Next.js 16.5 App Router, React 19.3, TypeScript, Tailwind 4.** This was the proposed stack in
  CLAUDE.md. `cacheComponents` stays off: every screen is a client screen over a local store, so
  there is nothing to cache on the server.
- **Vitest + Testing Library + jsdom** for the JS test runner (CLAUDE.md had it as TBD). It is
  quick, reads the same tsconfig paths, and uses Jest-style APIs that the team already knows.
- **Libraries**, each picked for one job: `zustand` (demo store with persistence and cross-tab
  sync), `input-otp` (accessible OTP field), `sonner` (toasts), `motion` (choreographed
  transitions), `lucide-react` (icons), `clsx` + `tailwind-merge` + `class-variance-authority`
  (variants). No component kit: the console needs its own density and RTL behaviour, and a kit's
  defaults would fight both.
- **Playwright** for screenshots only (`npm run screenshots`). It is not an e2e suite.

## Data and state

- **One engine, two places to run it.** `src/data/engine.ts` is a pure, immutable state machine:
  case → L1 → incident → L2 → aggregator → fix → customer update. `src/store/demo.ts` wraps it in
  a zustand store persisted to `localStorage`. This started as "no backend"; since PR #5 the same
  engine also runs in FastAPI (`backend/app/domain/engine.py`, a port), and the store talks to it
  when `NEXT_PUBLIC_CASERELAY_API_URL` is set. The types in `src/data/types.ts` are the contract.
  See "Backend" below.
- **Cross-tab sync** through the `storage` event, so the presenter can show the console and the
  aggregator portal in two windows. Last write wins, which is fine for one presenter.
- **Time is real.** L1 steps, SLA timers, reminders and the aggregator agent run on
  `Date.now()`. `AgentRunner` ticks the engine once a second. `tick` returns the same object when
  nothing is due, so idle screens don't re-render.
- **Grouping waits for L1.** A new case is grouped into an incident only after its investigation
  finishes. That way the console shows the live "L1 investigating" state first, and the grouping
  is a visible moment. Spawned customers arrive already investigated and join at once.
- **MCP log only for connected agents.** Reminders to aggregators without an agent (Sahab) go to
  the case thread, not the MCP log; that log belongs to the aggregator's agent.
- **Unknown owner blocks approval.** Scenario 3 comes back as owner *unknown* at 31%. The case
  can't be approved until a human sets an owner (Edit). Nothing leaves Soob on an AI guess.
- **Hydration gate = loading state.** Screens render their loading skeleton until the browser
  copy of the demo is loaded. `?state=empty|loading|error` forces a state for review and
  screenshots.

## i18n and RTL

- **Locale in the route** (`/en`, `/ar`). `app/[lang]/layout.tsx` is the root layout and sets
  `<html lang dir>` on the server, so Arabic is right-to-left on first paint.
- **JSON catalogues per namespace** (`src/messages/{en,ar}/*.json`) instead of the TS
  dictionaries in PLAN.md. JSON is easier for Ajlan and Nawaf to edit and diff. Keys are still
  typed: `useT("console")` only accepts keys that exist, and a test fails when the two languages'
  keys differ or a string is empty.
- **Arabic plurals** use `Intl.PluralRules` (zero/one/two/few/many/other).
- **Western digits in both languages** (`ar-SA-u-nu-latn`): the common choice in Saudi product UI,
  and steadier in tables and timers.
- **Logical utilities only.** An ESLint rule fails on physical left/right classes. It was narrowed
  so prose such as "{time} left" or "right-to-left" in strings isn't flagged.

## Layout and shells

- **Three frames.** Soob staff (console, incidents, scorecard) get an ink top bar (replaced by an
  icon rail in the calm redesign, see below). The aggregator
  portal gets a light bar in the aggregator's colour with their name ("Nova Mobile"), so it never
  reads as Soob's console. The customer chat has no chrome.
- **A top bar, not the ink side rail from PLAN.md.** Three staff sections don't justify a rail,
  and the console needs every horizontal pixel for its three panes at 1440. *Superseded:* with
  five staff sections the calm redesign moved to a narrow icon rail.
- **Presenter bar at the bottom, not the top** (PLAN.md said top). At the top it pushed the real
  product down and competed with each screen's own header. Docked at the bottom on ink, it reads
  as "not the product". It reserves its height through `--presenter-h` while open.
- **The presenter panel is hidden until Shift+D**, with no pill or handle on screen, so judges only
  see the product. It isn't stored, so every load starts hidden. It has no link to Nova's portal.
- **Routes.** `/{l}/overview`, `/{l}/console?case=`, `/{l}/incidents` and
  `/{l}/incidents/[id]`, `/{l}/scorecard`, `/{l}/agents`, `/{l}/nova`, `/{l}/nova/cases/[id]`,
  `/{l}/nova/mcp`, `/{l}/chat`. `/{l}` redirects to `/{l}/overview`; the bare `/` still
  redirects to `/en/console`. Console selection is a search param, so
  switching cases doesn't remount the screen.
- **Nova's portal is a separate entry point** at `/{l}/nova`, opened by its address like the
  aggregator's own app. Soob's console and incident pages show the owner's status but don't link
  into the portal.
- **Language toggle keeps the query string**, so switching language keeps the selected case.

## L2 console layout

Prototyped three directions at `/prototypes/console-layout` with the Emil `prototype` picker,
then deleted the route. Screenshots are in `screenshots/prototypes/`.

| # | Variant | Axis | Wins when | Costs |
|---|---|---|---|---|
| 1 | Three-pane | Spatial: queue, case and decision visible at once | A reviewer works a queue all shift | Evidence column is narrower (max 56rem) |
| 2 | Focus | Single-case flow: stepper on top, evidence wide, decision docked | Each case needs deep reading | Hides SLA pressure; the queue is a strip of pills |
| 3 | Triage table | List-first density: table, case opens in a drawer | Scanning many similar cases | At 1440 the drawer crushes the table to two-word lines |

- **Picked Three-pane.** L2 is a daily, high-frequency job. The queue *is* the SLA instrument,
  so it must stay in view while a case is open, and the incident badge ("3 customers") is where
  the grouping moment shows in the demo. J/K and A/E/R/G keep it keyboard-first. Focus is kept
  as a later idea for a "deep review" toggle; the triage table would need a wider screen.
- **Peak labels isolate only the value.** Forcing `dir="ltr"` on the whole caption moved the
  Arabic word to the wrong side; now only "7/h" is wrapped in Unicode isolates.

## Review round 1 calls

- **Where AI confidence shows.** Every AI *judgment* shows its confidence next to the AI tag:
  L1's owner verdict (queue rows, incident list, verdict card), L1's grouping, L0's order match
  (chat order cards, the incident's first report) and an aggregator agent's confirmation and fix
  (the agent reports its own confidence over MCP). Procedural AI messages that claim nothing
  (the agent's "pulled the case, checking now", L0 asking for the phone number or OTP) carry
  the AI tag only. Customers never see L1's verdict, only status updates, so the chat header's
  AI tag is a disclosure rather than a judgment.
- **Keyboard approval takes two presses.** In the console, `A` arms Approve (outlined button,
  live "Press A again to approve and send") and a second `A` within 4 s approves. Escape or the
  timeout cancels. A mouse click is still one click, which keeps the "approves in one click" demo
  beat. A single stray key should never send a case to an aggregator.
- **Letter shortcuts can be turned off** (WCAG 2.1.4) with a switch in the queue footer, saved
  with the demo. Arrow keys and J/K while the queue list has focus keep working.
- **Toasts sit top-center under the header** for 3 s, so they never cover the decision rail's
  Activity list or the presenter bar.
- **`--color-line-input`** (3:1 on white) is the border for text fields. `line-strong` stays
  for dividers and cards where 3:1 isn't required.
- **Focus on dark surfaces.** Anything marked `data-surface="ink"` (staff header, presenter bar,
  call view) uses the light ink foreground for its focus outline. The accent outline vanished
  on ink.
- **Unknown-owner cases still group.** Scenario 3 cases join one incident once L1 finishes, even
  though no owner is named: the incident is the right place for a human to assign one owner for
  everyone. Approval stays blocked until that's done.

## Review round 1 calls (reviewer 2)

- **Customers hear the owner a human approved.** Customer messages come from the case's current
  verdict, not the scenario script. When the routing still matches L1's finding, the tuned
  scenario copy is used; after an edit, a plain owner-aware template ("it's on our side" /
  "it's on Nova Mobile's side"). The rail previews the exact text under "What customers will
  read" before Approve.
- **Late joiners are covered by the standing approval.** Once a person approves an incident,
  a same-root-cause case that L1 groups into it later goes straight to the owner, and the
  customer is told. The person approved the root cause and the owner, not a fixed list. The case
  records a `covered` action with the approver and incident, so every sent case still names the
  human behind it. If the verdict needs changing, the reviewer edits the incident.
- **Soob-owned cases close from the console.** There is no outside agent to post a fix, so the
  reviewer marks it fixed ("Mark fixed and tell customers"). That counts as the fix and stops the
  timer.
- **Customer tracker copy stays neutral.** Steps are Received, Finding the cause, Being fixed,
  Fixed. Customers never learn who the owner is from the tracker.
- **Free text is masked like fields.** A customer's statement hides phone numbers (keeps the last
  two digits) and emails until a reviewer reveals the customer, which is logged.
- **Shortcuts follow key position.** `A`, `E`, `R`, `G`, `J`, `K` read `KeyboardEvent.code`, so
  they work the same on an Arabic layout.
- **Long lists cap at 50 rows** with "Show more", for affected customers and the MCP log.
- **AI confidence tops out at 99%.** A rounded 100% would read as certainty.

## Review round 2 calls

- **The incident holds the approval.** Who approved is read from the incident's timeline, not
  from whichever case leads it. Every case covered by that approval names the same person, even
  if its first reporter joined late.
- **The neutral "fixed" message after a reroute.** When a human changes the owner, there is no
  tuned scenario copy for the new routing. The customer gets "the problem is fixed" in their
  language, without naming anyone. The rail previews both messages before approval.
- **After a decision, focus goes to its outcome.** The button you pressed is gone, so focus moves
  to the outcome heading ("Approved and sent"). It moves only if focus was in the rail or lost,
  never pulling focus from elsewhere.
- **Rejected stays "Finding the cause" for customers.** A rejection sends the work back to a
  person; nothing new is true for the customer yet.
- **Arabic always renders in Plex Arabic.** `:lang(ar)` applies the font on the element, so an
  Arabic quote inside an English page gets the right face. The Latin Plex skips Next's Arial
  fallback metrics, which carried Arabic glyphs.
- **Chat widgets aren't announced twice.** The message log is a live region; the status tracker
  and update cards under a bubble are `aria-live="off"`. The bubble text carries the news.
- **Customers' own names are masked in their statements**, whole words only, as the first letter
  plus dots.
- **Toasts sit at the bottom centre.** The decision is confirmed in the rail itself, so the toast
  is an echo and should stay out of the case header and the rail.
- **Timer copy says how long it ran.** "Stopped after 18m", so the time reads as a duration, not
  a clock time.

## Motion (Phase 4)

- **One rule: motion marks a change the system makes while someone is watching.** `useChangedWhileWatching(value, scope)` is false on arrival and resets when the viewer moves to another case or incident, so nothing animates on mount, on J/K, or on a reload. Only a change under a watching eye moves.
- **Six motions, all short, all on the existing `--ease-out`:**
  1. L1 finishes: the verdict rises in (260ms, 6px), evidence follows 60ms later (4px). The investigating card itself doesn't exit; it is replaced.
  2. Each L1 step ticks over as it finishes: the check scales from 0.6 (180ms). Steps already done on arrival are still.
  3. ~~A decision brings the outcome in.~~ Removed in the remove-animations pass: decisions are often made with A A, and a keyboard action's result should be instant.
  4. The customer count chip flashes accent-soft (900ms, colour only) when grouping adds customers.
  5. The SLA timer flashes success-soft once when it stops.
  6. Chat bubbles that arrive after the thread is on screen rise 8px; the history on load is still.
- **Reduced motion keeps the fade and drops the movement.** The entrance and tick classes set their rise/scale to zero under `prefers-reduced-motion`; everything else is zeroed by the global rule.
- **Rejected:** queue selection on J/K (keyboard, 100+/day), counting-up numbers (data being read), staggered affected-customer rows (a table people scan), route transitions (core navigation), hover lifts on rows and cards (colour is enough).

## Review round 3 calls

- **The console holds the case it opened on.** With no `?case=`, it opens the most urgent case and keeps it until the reviewer moves (J/K, click). A new urgent case appears in the queue rather than replacing the screen. This trades auto-follow for a stable screen, which the decision focus and the two-press guard both need.
- **Only a fresh key press counts as a shortcut.** Autorepeat is ignored for A, E, R and G.

## Remove-animations pass

Every existing animation went through the "You don't need animations" gate.

- **Removed:**
  - Queue row colour fade: selection moves with J/K, a keyboard action at 100+/day.
  - Relay track colour fades: the console header isn't remounted per case, so J/K faded every hop.
  - Decision outcome entrance: often triggered by the keyboard.
  - SLA bar `width` transition: functional data. The 500ms easing smoothed each one-second tick and animated a layout property.
  - Code-entry slot border fade: each digit typed moved it.
- **Kept:**
  - The button press scale (0.97) and send-button press (0.95): feedback.
  - Spinner, investigating dot and typing dots: loading indicators that end.
  - Fake caret: mimics a real caret.
  - The call view's speaking bars: show who is talking.
  - The system-driven entrances, tick and flashes from Phase 4.
- **The colour flash stays at 900ms, over the 300ms UI budget, on purpose.** It moves nothing and blocks nothing, and it is there to catch an eye that was elsewhere when the count changed. At 250ms it would be missed.

## Animation performance pass

Checked from code against the 8ms (120Hz) budget. Nothing needed changing after the removals.

- **Composite only:**
  - entrance (`opacity`, `translateY`) and tick (`opacity`, `scale`);
  - press scales, the Switch thumb, the spinner and the pulse dots;
  - the call's speaking bars: Motion 15 `scaleY`, which goes through WAAPI and can be accelerated.
- **Paint tier, accepted:**
  - The flash (`background-color` + `box-shadow`) runs on a chip or a timer span, once, on a rare system event.
  - The investigating row's background fade and the call ring's `box-shadow` are about a 64px area, a few times per call.
  - A composite-only version of the flash would need an overlay that tints the text, so it isn't worth it.
- **No layout animation:** the SLA bar's `width` transition was removed in the previous pass. No `transition: all` (Tailwind's `transition` lists paint and composite properties only). No `will-change`.
- **Main thread:**
  - No per-frame React state. The clock and the agent tick are 1s intervals.
  - Entrances are CSS keyframes, so they hold up during the store update that triggers them.
- **Not verified:** a recording on a mid-range phone, the chat at 390px especially.
- **review-animations ran separately.** Its files were on disk the whole time, but this session couldn't load it as a skill, so its SKILL.md and STANDARDS.md were followed by hand. See "review-animations pass" below.

## Interface polish pass (make-interfaces-feel-better)

- **Press scale is 0.96 everywhere.** It was a mix of 0.95 and 0.97.
- **Wrapping:** headings (h1–h3) use `text-wrap: balance`, paragraphs use `pretty`. Set once in the base layer. Truncated headings are unaffected.
- **Hit areas:**
  - Icon buttons stay 32px to look at but have a 40px target, through an `::after` that extends 4px on each side.
  - The masked-data reveal eye has a 36px target, which fits inside its table row without overlapping the next one.
  - The chat header's buttons are already 44px and don't extend.
- **Rejected:**
  - A crossfade on the copy → check icon: it's rare, and the colour change already shows the copy happened.
  - Replacing structural borders with shadows: in this dense tool, the borders are the structure.
  - Raising the 32px text buttons to 40px: the console's density was a deliberate call.

## Impeccable typeset, layout and polish pass

The interview was replaced by the handover brief (calm enterprise, IBM Plex, EN/AR RTL, 1440 staff
and 390 chat), since the handover says not to stop for questions. Every screen was shot fresh in EN
and AR. The type scale, Arabic line heights, spacing rhythm and states already held from earlier
rounds, so this pass made two fixes and no redesign:

- **The selected queue row loses its side bar.** A bar down one side of a rounded box is on
  Impeccable's ban list, and the row already shows selection with a tinted fill and a full accent
  border. The list's focus ring is unchanged.
- **The rail's "Nothing leaves Soob…" line wraps evenly.** The text sat beside an icon as an
  anonymous flex item and broke with "it." alone on a line, so it now has its own `text-pretty` span.

`scripts/screenshots.mjs` was also reformatted, because CI's `format:check` failed on it.

## review-animations pass

Every remaining animation was checked against the skill's ten standards and STANDARDS.md.

- **Fixed: the presenter's agent switch thumb slid by animating `inset-inline-start`, a layout property.** It now moves with `transform` (`translate-x-3`, mirrored in RTL) on the strong ease-out. Test: `PresenterBar.test.tsx` "slides the agent switch thumb with a transform".
- **Fixed: transitions that named no curve used Tailwind's built-in ease, which is weak for press feedback.** `--default-transition-timing-function` now points at `--ease-out` in `globals.css`, so every press scale and colour change uses one curve.
- **Kept, with reasons:**
  - The 900ms colour flash is over the 300ms budget on purpose. It's a highlight, not a movement, and it marks a change the system made while someone watched.
  - The tick starts at `scale(0.6)`. That's a small icon, where the icon rule allows 0.25 to 1, not a panel.
  - The CallView ring's 300ms `box-shadow` transition repaints a 64px circle twice per call, so it isn't a frame risk.
  - Hover effects only change colour, so they don't need hover gating. Press scale uses `:active` at 0.96.
- **Verdict: Approve.** Nothing animates on a keyboard action, nothing uses `transition: all`, nothing starts from `scale(0)`, and reduced motion keeps the fades and drops the movement.

## learn-taste

The session had no taste corrections from the user, only the handover brief, so no taste rules were recorded. Proposal only, not applied: add "Before building or changing UI, read DESIGN.md." to CLAUDE.md once the team agrees.


## DESIGN.md (Impeccable `document`)

`DESIGN.md` and `.impeccable/design.json` were written from the code, not from intent. The calls that weren't mechanical:

- **The North Star is "The Quiet Control Room".** Colour and motion are spent only on four signals: an owner, a breach, low confidence and an approval. That is the brief's "calm enterprise" turned into a rule a reviewer can apply.
- **The palette has names.** Night Desk Navy, Relay Teal, Partner Violet, Breach Red, Caution Amber, Resolved Green, Cool Paper and White Sheet.
- **Twelve named rules, each checked in the code.** Seven came from the build (One Owner Colour, AI Is Always Labelled, Masked by Default, Logical Sides Only, Motion Marks a Change Someone Is Watching, No Side Bars on Rounded Boxes, Western Digits). The writer added five (Four Signals, One Swap, Arabic Never Tracks, Flat and Bordered, Signal Is Not Depth).
- **Inconsistencies found and left as they are.** Each is small and none breaks a must-pass check:
  - `themeColor` doesn't match ink.
  - `--text-3xl` and `--ease-in-out` are unused.
  - Console text fields lack the partner portal's focus ring.
  - Table header weight differs between incidents and the portal.
  - A few font sizes and radii sit off-scale (`text-[10px]`/`[11px]`, `rounded-[2px]`).
  - Two hover colours are redundant.
  - The partner monogram is hard-coded.
  - Page title sizes differ between staff and partner pages.
- **The investigating chip in the queue is teal, so it borrows Soob's owner colour.** Kept. While L1 investigates, the case *is* with Soob, so the colour tells the truth. The final reviewer didn't flag it.

## Final review fixes

The final reviewer passed all six checks and found 2 P1s and 7 P2s; all were fixed (details in `REVIEW-LOG.md`). The calls behind them:

- **J/K belong to the screen, not the list.** The focused list used to clamp J at the end of the review list while the screen-wide handler crossed into Decided. Letters now always go through the screen-wide shortcut, so they behave the same wherever focus is and the shortcuts switch turns them off everywhere (WCAG 2.1.4). Arrows, Home and End stay with the list.
- **Toasts are a staff echo.** They never mount on the customer chat. Dismissing them on entry also covers a presenter switching tabs mid-toast.
- **Page titles come from the catalogues**, through one `pageTitle(page)` helper. That way the template " · CaseRelay" stays in the root layout.

## Calm redesign (commits 809db5a to 42f50d4)

A second visual pass after the first build, to make the staff side quieter. These calls supersede
earlier ones where they disagree; the J/K bullets above are kept as history.

- **Icon rail, not a top bar.** The staff shell is a narrow, sticky icon rail (z-30, above the
  page) with Overview, Review, Incidents, Scorecard and Agents. Five sections now justify a rail,
  and it costs less width than the top bar's labels did.
- **The console was too dense.** It now has a glass queue pane and one floating frame. Chips,
  buttons and the AI tag lose their borders. Queue rows drop the case ID and the confidence %
  (the AI tag stays; the verdict still shows confidence). Evidence and the customer preview start
  folded, and the verdict's warning boxes became one line.
- **Geist for Latin, IBM Plex Sans Arabic for Arabic.** Arabic keeps Plex Arabic, still applied
  by `:lang(ar)`.
- **An Appearance menu on the rail.** System, Light or Dark; ten colour schemes per mode; glass or
  solid panes; comfortable or compact density. Saved per device and applied by an inline head
  script before first paint, so nothing flashes. Accent fills use an on-accent text token so
  light accents stay legible.
- **J/K and the shortcuts switch are gone** (139113e). With search and filters on the review tab,
  the queue is browsed by pointer and arrow keys; A, E, R and G stay as the decision shortcuts.
  Removing the letters also removed the WCAG 2.1.4 switch they needed.
- **No auto-select on the review tab.** The console opens on "No case selected" (this replaces
  "the console holds the case it opened on" from review round 3). Search by name, phone, case or
  incident, with assignee, owner, channel and past-SLA filters. The quote box has a minimum
  height so the verdict starts at the same height on every case.
- **The customer can own the fault** (scenario 7, CR-24827: data bundle active, mobile data on the
  other SIM). Approving sends the customer the fix steps and opens no partner case.
- **Overview is the landing page.** Trend lines, SLA health and the relay funnel, on one grid.
- **Agents page.** What L0 and L1 know, which tools they may call (a switch per tool; handing off
  to a person can't be turned off) and their settings. Hiding order IDs and human approval of
  every verdict are locked on. Mock data; settings persist in the browser.
- **One page column.** Incidents, Scorecard, Overview and Agents share `PageContainer`, so widths
  and gutters match.

## DESIGN.md re-documented after the redesign

`DESIGN.md` and `.impeccable/design.json` were rewritten from the code after the calm redesign.
Teal became Relay Blue; ink is now only the presenter bar and the call view; the customer owner is
grey. New rules: One Frame, and Fill Before Line (which replaces Flat and Bordered). Inconsistencies
found in the code and left for a later pass:

- `globals.css:17` says ink is for partner bars, but the partner bar is white.
- `--radius-xl` and `--radius-2xl` are both 16px.
- ActionRail text fields use `border-line`, not `line-input`, so their edge misses 3:1.
- The queue search field has no edge at rest and removes its focus outline.
- The filter menu animates on open, and queue rows fade their selection colour: both break the
  motion rule (motion marks a change the system makes while someone watches).
- Staff cards differ: Overview uses `rounded-xl border`, Incidents and Scorecard use
  `rounded-lg border bg-surface shadow-e1`.
- Off-scale sizes remain (`text-[10px]`, `text-[11px]`, `rounded-[5px]`, a 1.75rem stat).
- `text-white` is hard-coded in PartnerShell, Button and TraceWaterfall.
- The Chip "ink" tone now renders grey.
- The Appearance menu's swatches don't match the scheme colours exactly.

## Backend (PR #5)

- **FastAPI port of the TS engine, not a rewrite.** `engine.ts` stays the source of truth. Content
  (`backend/app/seed/content.json`) and a recorded story (`backend/tests/golden/story.json`) are
  exported from the TS tests, and the Python suite replays the story, so the two engines can't
  drift silently.
- **One shared Command union.** The front end sends the same commands to its local engine or to
  `POST /api/commands`; the backend answers with a revision, and `GET /api/stream` pushes state
  over SSE.
- **In memory, one worker.** State lives in the process, optionally saved to `STATE_FILE`. One
  presenter doesn't need a database, and one worker keeps the SSE stream consistent.
- **Hard limits for a public demo.** At most 500 cases (409 with `code: demo_full`), 2000
  characters per text field, 64 KiB per body. A decision that changes nothing answers 409;
  validation errors answer 422.
- **Aggregator API with a token per aggregator.** `/api/aggregator/*` serves the MCP tools over
  HTTP. The MCP transport itself isn't built.
- **Customer tracker route** (`/api/customer/tracker`) returns only what a customer may see: no
  order IDs.

## Wording: "operator", not "aggregator"

- **Nova, Rawabi and Sahab are called operators.** In telecom an aggregator is the company in
  the middle, which is Soob's role. The brands Soob sells are operators (MVNOs), and some judges
  work at such companies. Every screen, document and model prompt now says "operator"
  (Arabic: المشغّل, one spelling, replacing both المجمّع and المجمِّع). Soob itself may still be
  called an aggregator or enabler.
- **The code keeps `aggregator`.** `aggregatorId`, the `aggregator` owner value,
  `/api/aggregator/*`, `AGGREGATOR_TOKENS`, message keys and file names stay as they are:
  renaming them would break the API contract and the TS/Python parity for nothing a person sees.
  The one exception is L1's tool `operator.status` (was `aggregator.status`) and its `operator`
  argument, because the review console prints both. L1's prompt tells the model to write
  "operator" in prose and still return `"aggregator"` as the owner.
- **Sentinel's "operator network" is now "host network".** Sentinel already used "operator" for
  the mobile network a line rides on. With the brands called operators too, the two would read as
  the same thing, so the network is the host network (الشبكة المضيفة).
- **A guard test** (`frontend/src/i18n/wording.test.ts`) fails if a message, the exported demo
  content or the agents' catalogue says "aggregator" or مجمّع again.

## Product calls from the judge-question rounds (8 Dec 2026)

The team went through the questions a judge is likely to ask. These are the calls that came out
of it. The agreed answers are in `docs/JUDGE-QA.md`.

- **One product, two ways in.** Sentinel sees a fault first, or a customer reports it first.
  Sentinel finds the affected customers and gets them repaired before they call; the relay gets a
  cause inside an operator fixed by that operator.
  The pitch needed one story, and without this the two halves read as two products that both
  handle an eSIM fault at Nova. The join between them (a Sentinel incident going out through the
  operator bridge) is not built and is named as the next step.
- **One rule for approvals.** "A person approves everything" was not true of Sentinel's automatic
  retries. The rule that holds for both halves: a person approves every diagnosis an AI writes,
  anything sent to another company or run on its systems, and any fix over 200 customers. Only a
  low-risk, reversible retry on Soob's own systems runs alone.
- **One unit of value: a support contact, at SAR 6.59.** The deck's figure (floor wage, GOSI and
  seat over 739 contacts per agent a month). SAR 11 and the first model are retired. The relay's
  return is stated in the same unit as Sentinel's (contacts shortened and repeats removed), so the
  business slide adds up to one number.
- **"Fixed" should mean verified, and in the relay it doesn't yet.** Sentinel counts a customer as
  fixed only when the follow-up event arrives. The relay takes the operator's word. The answer
  says so and names it as the relay's next step (GAPS 29).
- **The relay's new idea is the comparison across operators.** Soob sells for every operator, so
  the others are a control group no single operator has. Ticket exchange between companies
  (e-bonding, TMF621) and agents reading tickets over MCP already exist, so neither is pitched as
  the invention.
- **No listing pause.** #21 marked a failing product as paused on Soob after an approval, and
  reopened it once an install confirmed the fix. Removed in #25: pausing a listing stops too much
  for one fault.
- **The buyer pays per line; its partners join free; Soob is the pilot, not the money case.** The
  deck (rev 7) is the source of truth: any Saudi MNO, MVNO or MVNO platform buys, at a proposed
  SAR 0.80 or 1.00 per line per year. An earlier draft of these docs had Soob as the only payer;
  at about 250,000 lines its return is below 1×. Partners (host MNOs, MVNEs, eSIM vendors, the
  MVNOs on a platform) join free, because a fee would give them a reason to stay on email. The
  docs say "partner operators join free", since "operator" on the slides is the buyer.
- **The clock times an SLA that already exists.** CaseRelay doesn't set one. We assume each
  operator's agreement with Soob carries an SLA; the demo uses 4, 6 and 8 hours. Where there is
  none, the scorecard is the record to negotiate from.
- **A person stays at L2.** One approval names a partner as at fault and messages every affected
  customer. The standing approval keeps that to one decision per fault.
- **No webhook before the deadline.** It is the right next step for operators that won't watch a
  portal, but it adds nothing a judge can see, so it is named as next and not built.
- **The stage runs without a model key.** A wrong verdict on stage costs more than saying that L1
  is scripted there. With a key the model chooses its own read-only checks; the case's verdict
  stays the written one.
- **Confidence is not accuracy.** The 92% is written into the demo case. The measure for a pilot
  is how often the reviewer changes L1's verdict.
- **Return to Soob and "Stop auto-join" stay out of the stage path.** Both are built and tested,
  and kept for questions.
