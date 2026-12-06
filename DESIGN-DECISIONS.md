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

- **No backend.** `src/data/engine.ts` is a pure, immutable state machine: case → L1 →
  incident → L2 → aggregator → fix → customer update. `src/store/demo.ts` wraps it in a zustand
  store persisted to `localStorage`. A real backend replaces the engine calls one by one; the
  types in `src/data/types.ts` are the contract.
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

- **Three frames.** Soob staff (console, incidents, scorecard) get an ink top bar. The aggregator
  portal gets a light bar in the aggregator's colour with their name ("Nova Mobile"), so it never
  reads as Soob's console. The customer chat has no chrome.
- **A top bar, not the ink side rail from PLAN.md.** Three staff sections don't justify a rail,
  and the console needs every horizontal pixel for its three panes at 1440.
- **Presenter bar at the bottom, not the top** (PLAN.md said top). At the top it pushed the real
  product down and competed with each screen's own header. Docked at the bottom on ink, it reads
  as "not the product". It reserves its height through `--presenter-h` and collapses to a
  floating pill, which also hides it from phone screenshots.
- **Routes.** `/{l}/console?case=`, `/{l}/incidents` and `/{l}/incidents/[id]`,
  `/{l}/aggregator`, `/{l}/aggregator/cases/[id]`, `/{l}/aggregator/mcp`, `/{l}/chat`,
  `/{l}/scorecard`. `/` redirects to `/en/console`. Console selection is a search param, so
  switching cases doesn't remount the screen.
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
