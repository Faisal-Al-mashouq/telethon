# CaseRelay: project report

Telethon 2026, Track 2 (telecom AI). Team: Faisal, Ajlan, Nawaf. Built for **Soob (صوب)**, a Saudi
marketplace that compares and sells mobile plans, SIMs and eSIMs from several operators. Soob is a
licensed broker, not an operator. **Confidential: the idea is not to be shared outside the team.**

This is the one place that says what exists, how to run it and what is still open. The other docs go
deeper on one topic each (see [Where things are](#where-things-are)).

## In one paragraph

CaseRelay turns a customer's complaint into one structured case and relays it through four layers:

1. **L0** is an AI front door that talks to the customer in Arabic or English.
2. **L1** is an AI investigator that names the fault's owner, with its confidence and evidence.
3. **L2** is a Soob engineer who approves, edits, rejects or reassigns that verdict.
4. **The owner** fixes the fault: Soob, an operator such as Nova Mobile, or the customer.

An operator gets the case in its own portal, or its own AI agent picks it up over MCP. An SLA clock
runs, with reminders, until the fix is posted. Every affected customer hears what happened in their own
language. Product truth is in [PRODUCT.md](PRODUCT.md).

**Sentinel** is the other way in. It watches the service events Soob already receives, finds a fault
before anyone calls and gets each affected customer repaired. The relay above is for what the events don't
show, and for getting a cause inside an operator fixed by that operator. The two run side by side
today; sending a Sentinel incident to the operator through the bridge is not built.

**One rule for approvals.** A person at Soob approves every diagnosis an AI writes, anything sent to
another company or run on its systems, and any fix that touches more than 200 customers. Only a
low-risk, reversible retry on Soob's own systems for 200 customers or fewer runs alone.

## Status (7 Dec 2026)

| Part | State |
|---|---|
| Front end (`frontend/`) | Done. Every screen in EN and AR, with full RTL. Runs on its own or against the backend. |
| Backend (`backend/`) | Done for the demo. A FastAPI port of the front end's engine, hardened for a single-instance deploy. |
| AI (L0, L1) | **Model when keyed, rigged without.** With `L0_API_KEY` set, L0 answers the chat's open turns and L1 picks its own read-only tool calls (`backend/app/l1/`) over fake telemetry. Without a key, or when the model fails, L0 follows fixed rules and L1 runs each scenario's scripted tool calls and returns its seeded verdict. The case's verdict stays the seeded one either way. Without a backend, L1 shows the scripted steps in `scenarios.ts`. |
| MCP | The tool contract is served over HTTP with a token per operator. The real MCP transport isn't built yet. |
| Voice (HUMAIN) | Mocked in the browser. |
| Deploy | `backend/Dockerfile` is ready. No host has been chosen. |

**Pull requests:**

| PR | What | State |
|---|---|---|
| #1, #2 | Claude Code team setup, CI static checks | Merged |
| #3 | The front end, including the calmer redesign | Merged |
| #4 | Duplicate of #3 | Closed |
| #5 | The backend, plus the front end's remote mode | Merged |
| #6 to #11 | Dependabot updates. TypeScript 7 (#10) and Python 3.15 (#7) are major jumps, so test them before merging. | Open |
| #12 | Hidden presenter panel (Shift+D), Nova's portal at `/{l}/nova`, and this doc update | Open |

## What was built

### Screens

All routes sit under `/en/…` or `/ar/…`. `/{l}` lands on Overview.

| Screen | Route | Who it's for | What it does |
|---|---|---|---|
| Overview | `/{l}/overview` | Soob staff | What CaseRelay is in one line (the page title), then the relay live: Report (L0) → Diagnose (L1) → Approve (you) → Fix (owner) → Tell (customer), each leading with its last 24 hours, with Sentinel's lane underneath, and a proof strip (hours not days, a person approves, found before the call, AI you can check; seeded cases and sample history are labelled). Below: "Needs your review", SLA health, open incidents and where open cases sit. See `docs/OVERVIEW.md`. Every row links into the case or incident. |
| Review console (L2) | `/{l}/console?case=` | Soob reviewer | The queue sorted by time left, with search and filters (assignee, owner, channel, past SLA). The case shows L1's live steps, then its verdict and evidence. The decision rail has approve, edit, reject and reassign, and keys A (press twice), E, R and G. The tab opens on "No case selected". |
| Incidents | `/{l}/incidents`, `/{l}/incidents/[id]` | Soob staff | Customers grouped by root cause. Personal data is masked, and revealing it is logged. Shows the owner's status with its SLA timer, the timeline, and the update in both languages. |
| Sentinel | `/{l}/sentinel` | Soob staff | Proactive detection: watches 12,000 subscribers' service events, opens pre-cases for broken journeys and silent lines, groups them into attributed incidents (cell, cohort or line), runs verified playbooks (auto on Soob's systems, a person approves anything over 200 customers or on a partner's systems) and tells customers in their language. Needs the backend. Overview shows Sentinel as a lane under the relay and in the "Found before the call" proof card. Design: [docs/sentinel/DESIGN.md](docs/sentinel/DESIGN.md), 70 s script in §14. |
| Scorecard | `/{l}/scorecard` | Soob support lead | Owners compared on time to fix and how often reminders were needed, plus AI accuracy. |
| Agents | `/{l}/agents` | Soob staff | What L0 and L1 know, their tools and their settings. Each tool says how it runs: **L1 tool** (the ones `backend/app/l1/tools.py` implements; the model calls them, or the scripted L1 when there's no key), **Scripted flow** (L0's model only talks; the chat finds the order, opens the case and sends updates in code) or **Planned** (not built: `check_payment`, `handoff_to_human`, `absher.match_id`, `group_into_incident`; listed in their own group, not counted on the tab). Tools are read-only: nothing in an investigation reads an on/off switch, so none is offered. The header says Online only when `/api/health` names a model; without a key it says "Rule-based" (L0) or "Scripted" (L1). The 30-day figures carry the Sample tag. The settings are stored in the browser but **don't change the demo engine yet**. |
| Nova's portal | `/{l}/nova`, `/{l}/nova/cases/[id]` | The operator's team | Nova Mobile's own app: open cases from Soob, the evidence pack and "Post fix". It has its own address. Soob's screens show the owner's status but don't link into it. |
| MCP connection | `/{l}/nova/mcp` | The operator's team | The connection, the tool list and Nova's agent activity as it happens. |
| Customer chat and voice | `/{l}/chat` (390px) | The customer | The customer describes the problem in their own words, then confirms with phone and OTP, picks the order and watches a live status tracker. "Call instead" opens the mocked voice call. Order IDs are never shown. |

### On every screen

- EN and AR, mirrored, with Western digits in both.
- Empty, loading and error states (`?state=empty|loading|error`).
- An AI tag on every AI output, with its confidence wherever the AI makes a judgment, and who acted and when on every human action.
- Staff can choose the Appearance (System, Light or Dark, 10 colour schemes each, glass or solid panes, comfortable or compact density). The choice is saved per device and applied before first paint.

### The demo

- **Seven scenarios:**
  1. Payment taken, but no order created (Soob).
  2. The Nafath identity callback times out (Soob).
  3. A bundle isn't applied after a top-up (L1 isn't sure: owner unknown, 31%).
  4. Activation is stuck at the operator's provisioning step.
  5. The eSIM profile download fails (Nova).
  6. A number port-in is rejected (operator, 58% confidence).
  7. The data bundle is active but there's no internet: mobile data is set to the other SIM (customer).
- **Customer as owner** (scenario 7): approving sends the customer the fix steps and opens no partner case. Customer faults are never grouped into an incident.
- **Presenter panel:** hidden until **Shift+D**, with nothing left on screen when it's closed, and hidden again on every load. It does the following:
  - triggers scenarios 1 to 7;
  - spawns 20 customers with the same fault;
  - runs a big timer;
  - turns Nova's agent's auto mode on or off;
  - resets the demo;
  - links to the chat, console, newest incident and scorecard.

## How it works

```
customer chat ─┐                          ┌──────────── backend (FastAPI, one process) ────────────┐
console ───────┤  useDemo store           │ POST /api/commands ─► run_command() ─► new state       │
incidents ─────┼─ dispatch(Command) ──────┤ GET  /api/stream   ◄─ SSE snapshot on every change     │
portal ────────┘   local: runCommand()    │ ticker: L1 steps, SLA reminders, Nova's agent          │
                   remote: HTTP + SSE     │ /api/aggregator/*  bearer token per operator (MCP)     │
                                          │ /api/customer/tracker  (no order IDs)                  │
                                          └────────────────────────────────────────────────────────┘
```

- **One engine, two languages.** `frontend/src/data/engine.ts` is a pure state machine: case → L1 → incident → L2 → owner → fix → customer update. `backend/app/domain/engine.py` is a line-by-line port of it. Every change is a `Command` from one shared union (`frontend/src/data/commands.ts`, `backend/app/domain/commands.py`).
- **Two modes, same screens.**
  - **Local** (the default): the browser runs the engine and keeps the demo in `localStorage`, shared across tabs.
  - **Remote** (`NEXT_PUBLIC_CASERELAY_API_URL` set): commands go to the API and the state comes back over SSE. The server runs the clock, so tabs can't race.
  - Success messages wait for the server. Replies older than the newest state are ignored. A dropped stream shows one "reconnecting" notice after 5 seconds.
- **The TypeScript side stays the source of truth for content and rules.** The demo content is exported to `backend/app/seed/content.json`. A scripted story of every command is recorded to `backend/tests/golden/story.json`, and the Python engine must replay it exactly. Tests fail on both sides if either file is stale. To regenerate them:
  ```bash
  cd frontend
  UPDATE_BACKEND_FIXTURES=1 npm test -- contentExport
  UPDATE_BACKEND_FIXTURES=1 npm test -- engineStory
  cd ../backend && uv run pytest tests/domain/test_commands.py   # parity must stay green
  ```
- **API:**
  - `/api`: `health`, `state`, `stream` (SSE) and `commands`.
  - `/api/customer/tracker`.
  - `/api/aggregator/cases`, `/cases/{id}`, `/cases/{id}/evidence`, `/cases/{id}/status` and `/cases/{id}/fix`. These are the MCP tools `list_open_cases`, `get_case`, `get_evidence`, `update_status` and `post_fix`. Each needs that operator's bearer token, returns only its cases, masks personal data and logs every call.
  - Full detail is in [backend/PLAN.md](backend/PLAN.md) §6.
- **Limits:**
  - The demo holds at most 500 cases. Past that, the API answers 409 `demo_full` and the UI asks for a reset.
  - Free text is capped at 2000 characters and request bodies at 64 KiB.
  - A decision that changes nothing answers 409.
  - Streams end after `STREAM_MAX_SECONDS` and the browser reconnects.

## How to run

```bash
cp .env.example .env              # placeholders are fine for local use; never commit .env
cd backend && uv sync && cd ..
cd frontend && npm install && cd ..
```

**Both servers in one command** (from the repo root; Ctrl+C stops both):

```bash
bash -c 'trap "kill 0" EXIT; (cd backend && uv run --env-file ../.env uvicorn app.main:app --reload --port 8000 --timeout-graceful-shutdown 1) & (cd frontend && NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8000 npm run dev -- -p 3100) & wait'
```

**Front end only** (local engine): `cd frontend && npm run dev -- -p 3100`.

**Pages to open:**
- Staff: `http://localhost:3100/en/overview`.
- Customer chat: `/ar/chat`. The demo OTP is `482916`.
- Nova's portal: `/ar/nova`.
- Press **Shift+D** for the presenter panel. Use **Reset demo** there to start over.
- Sentinel: `/en/sentinel` (backend only). On that page the presenter panel has the 1 Payment / 2 eSIM / 3 Silent buttons and its own two-click **Reset Sentinel**. For the stage, start the backend with `STREAM_MAX_SECONDS=1800` and `SENTINEL_COST_PER_CONTACT_SAR=6.59` (the deck's value per avoided contact; the code's default is still the retired SAR 11); the full stage checklist, click path, resets and fallbacks are in [docs/sentinel/DEMO-RUNBOOK.md](docs/sentinel/DEMO-RUNBOOK.md).

**Production:**
- `backend/Dockerfile` builds a single-worker image. The demo's state lives in one process, so keep it to one worker.
- Set `ENVIRONMENT=production`. The server then refuses placeholder or short tokens, requires an https `FRONTEND_ORIGIN` and hides `/docs`.
- Set `STATE_FILE` and mount a volume to keep the state across restarts.
- Every variable is explained in [.env.example](.env.example). Details are in [backend/PLAN.md](backend/PLAN.md) §10.

**Scripts** (from `frontend/`, with the app running):

```bash
BASE=http://localhost:3100 node scripts/scenario5-walk.mjs                  # replays Scenario 5, saves screenshots/scenario-5
CASERELAY_API_URL=http://localhost:8000 BASE=… node scripts/scenario5-walk.mjs   # same, against the backend
BASE=http://localhost:3100 OUT=../screenshots node scripts/screenshots.mjs  # every screen, EN and AR
```

## Click-path: Scenario 5 (eSIM, Nova)

1. **`/ar/chat` at 390px.** The customer writes in Arabic that the eSIM won't download, enters their phone and OTP `482916`, and picks "5G unlimited eSIM". The case opens, and L0 promises updates in Arabic.
2. **`/en/console`.** Open the new "eSIM profile download fails" case. L1 runs its six steps, then gives its verdict: eSIM profiles ordered from Nova since 09:40 are not released, 92%, with trace, log and metric evidence. Under the verdict, the comparison across operators: Nova 0 of 23, Rawabi 27 of 28, Sahab 34 of 35.
3. **Shift+D, then "Spawn 20 customers".** Twenty more customers report the same fault, and L1 groups all 21 into one incident.
4. **Approve and send** (or press A twice). All 21 customers are told in their own language, and the case goes to Nova.
5. **The incident page.** The SLA timer runs. Nova's agent (on auto) picks the case up over MCP and posts the fix. The timer stops, and every customer row shows Fixed.
6. **The chat** shows two updates in Arabic, the cause and then the fix, and the tracker reads "Fixed".
7. **`/ar/nova`** shows the same case from Nova's side, in its own app.

## Quality

- **Tests:**
  - Front end: 124 files, 894 tests (Vitest and Testing Library). Every component has its own test file.
  - Backend: 376 tests (pytest and `TestClient`), including the story replay and a privacy test that checks no names, phones or notes are logged.
- **CI** (`.github/workflows/ci.yml`, on every PR and on `main`):
  - gitleaks;
  - a check that every changed component has a test;
  - ruff, ty and pip-audit for the backend;
  - ESLint, Prettier, tsc and npm audit for the front end.
  - Pre-commit runs ruff, gitleaks and basic file checks on each commit.
- **Must-pass checks**, all passed at the final front-end review (before the calm redesign and the backend; not re-run since):
  - no RTL breaks;
  - WCAG AA contrast;
  - a keyboard-operable console;
  - no order IDs shown to customers;
  - confidence on every AI judgment;
  - no customer message without a person's approval.
- **Reviews:**
  - The front end went through three rounds with fresh reviewers, then motion, polish and final reviews ([REVIEW-LOG.md](REVIEW-LOG.md)).
  - The backend went through an isolated review before merging, and every finding was fixed test-first (PR #5).
- **Scenario 5 walk:** passes in local and remote mode.

## Rules added on 8 Dec 2026

- **The comparison across operators.** Soob sells for every operator, so the others are a control group no single operator has. Scenario 5 carries it (`evidence.peers`): Nova 0 of 23 eSIM profiles released since 09:40, the others 61 of 63. The reviewer sees it per operator under the verdict. The owner's evidence pack and the evidence API carry the owner's own count against one total for everyone else, with no names.
- **Same fault.** L1 groups two reports only when the failure state, the operator and the product all match (`sameFault` in the engine). A report that differs on any of them stands alone.
- **Standing approval.** A later report of the same fault goes to the owner on the incident's approval, with no second review. The console shows how many joined this way, and a reviewer can stop it (`stopAutoJoin`). After that, later reports join the incident and wait for review; approving one adds it to the case the owner already has.
- **Return to Soob.** An operator can say a case isn't theirs, with a required reason (`returnCase`, `POST /api/aggregator/cases/{id}/return`, a folded form in the portal). Its clock, reminders and agent stop, every case it covered goes back to review with the reason on it, and no customer is told anything new. The reviewer sends it again, which opens a new case, or changes the owner. It is not an MCP tool yet.
- **The scorecard says its 30-day history is sample data.**
- **No listing pause.** #21 showed a failing product as paused on Soob after an approval. It was taken out in #25: pausing a listing stops too much for one fault.

The reasons behind these rules, and the answers for judges, are in [docs/JUDGE-QA.md](docs/JUDGE-QA.md).

## Known gaps and open decisions

**To decide as a team:**
- **Whether the reviewer sees the model's own verdict.** With a key, L1's model runs its own checks, but the case's verdict stays the written one. The stage runs without a key (runbook §1).
- **The business case.** The pitch deck (rev 7) is the source of truth: the buyer is a Saudi MNO, MVNO or MVNO platform, its partner operators join free, and Soob is the pilot partner. [PRODUCT.md](PRODUCT.md), "Business Model and Adoption", follows it. Still an assumption: that partner agreements carry the SLA the clock times.
- **The deploy host**, and staff sign-in before any real data. Right now `/api/state`, `/api/commands` and `/api/stream` have no authentication, so keep the API on a private network.

**Not built yet:**
- The real MCP transport around the operator routes.
- A webhook that sends an approved case into the operator's own ticket system. Today an operator sees a case by opening the portal, or when its agent asks the API.
- A scenario for a fault no operator owns, such as a government-side check declining an activation.
- The comparison across operators outside Scenario 5, and an L1 tool that computes it. It is written into the scenario.
- HUMAIN voice: `startCall()` in `features/chat/voice.ts` would emit the same `TranscriptLine` events.
- Logfire queries: `logfireUrl()` builds links, but the evidence comes from fixtures.
- An SMS OTP provider.
- Sending updates over SMS or a voice callback.
- Rate limiting and token rotation.
- More than one backend instance.

**Known rough edges:**
- The Agents page settings don't drive the engine.
- Evidence doesn't change after a verdict is rerouted.
- Turning Nova's agent's auto mode on or off isn't logged.
- In local mode, two tabs can both advance the same case. Present from one tab, or use remote mode.
- A dev-only React warning ("script tag while rendering React component") fires on the EN → AR switch. It comes from the appearance script in the root layout.
- Error states drop the shell chrome, and avatar initials stay Latin in Arabic.
- Soob's brand is unknown. Its colours are placeholders, swapped in one place (`--color-accent*` in `globals.css`).

**Not verified:**
- L1's accuracy. The confidence on each verdict is written into its scenario, and no real case has been run;
- any real figure from Soob: ticket volume, the share that are operator-side, days to close;
- the six must-pass checks after the calm redesign (queue rows no longer show the confidence %; the verdict still does);
- a real screen reader;
- real phones and mid-range phone performance;
- widths other than 1440 and 390.

## Where things are

| File | What it covers |
|---|---|
| [PRODUCT.md](PRODUCT.md) | Product truth: users, purpose, principles, constraints |
| [DESIGN.md](DESIGN.md) | The design system as built |
| [DESIGN-DECISIONS.md](DESIGN-DECISIONS.md) | Every design and product call, and why, in order |
| [REVIEW-LOG.md](REVIEW-LOG.md) | Review rounds, findings and fixes |
| [PLAN.md](PLAN.md) | The original front-end build plan (historical) |
| [backend/PLAN.md](backend/PLAN.md) | Backend design: API, parity, configuration, production |
| [CLAUDE.md](CLAUDE.md) | Setup, commands, testing rules, CI and team workflow |
| [docs/JUDGE-QA.md](docs/JUDGE-QA.md) | How the pitch is scored, and the agreed answer to each likely question about the relay |
| [docs/GAPS.md](docs/GAPS.md) | The design-gap audit: what was fixed, and the answer for each gap left open |
| [docs/sentinel/DEMO-RUNBOOK.md](docs/sentinel/DEMO-RUNBOOK.md) | Starting the demo, the stage click path, resets and fallbacks |
| `screenshots/` | Every screen in EN and AR, plus the Scenario 5 walk. Taken before the calm redesign; rerun the scripts above to refresh them |
