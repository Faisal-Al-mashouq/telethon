# CaseRelay UI: final report

Front end for CaseRelay, Track 2 (telecom AI), built for Soob. Internal to the team: the idea is
confidential. Branch `faisal/caserelay-ui`. Not pushed.

## Plan in 10 lines

1. One Next.js app in `frontend/` with mock data and no backend. Every AI step sits behind a small interface.
2. Routes live under `/{en|ar}/…`. The server sets `lang` and `dir`, so Arabic is right-to-left from the first paint.
3. The L2 review console is the hero: queue, case with L1 verdict and evidence, and a decision rail.
4. L1 groups cases into incidents. The incident view shows every affected customer, masked by default.
5. Nothing leaves Soob until a person approves. Approving sends the case to the owner and updates customers.
6. The aggregator portal and an MCP page let Nova's agent pick the case up and post the fix, which stops the SLA timer.
7. Customer chat (390px), plus a mocked voice call: AR/EN, phone OTP, order lookup. Order IDs are never shown.
8. The scorecard compares owners on time to fix and how often reminders were needed.
9. A presenter panel, hidden until Shift+D, plays scenarios 1–6, spawns 20 customers, toggles Nova's agent and resets the demo.
10. There were three fresh-reviewer rounds, then polish and motion passes and a final review. Decisions are in `DESIGN-DECISIONS.md` and the system in `DESIGN.md`.

## What was built

| Screen | Route | Notes |
|---|---|---|
| L2 review console | `/en/console` | The queue sorts by time left. It can be driven by keyboard: J/K, A twice to approve, E/R/G. The live L1 steps resolve into the verdict. |
| Incidents list and incident | `/en/incidents`, `/en/incidents/INC-0409` | Shows affected customers with masked PII and a logged reveal, the fix owner with the SLA timer, and the timeline. |
| Aggregator portal | `/en/nova`, `/en/nova/cases/AC-1031` | Nova's own app at its own address, with a "Post fix" action. Soob's screens show the owner's status but don't link into it. |
| MCP connection | `/en/nova/mcp` | The connection, the tool list, and Nova's agent activity as it happens. |
| Customer chat and voice | `/ar/chat` (390px) | The customer describes the problem in their own words, then goes through OTP and order pick to a live status tracker. "Call instead" opens the mocked voice view. |
| Scorecard | `/en/scorecard` | Owner league table and trends. |

Every screen also has:
- EN and AR, mirrored.
- Empty, loading and error states (`?state=empty|loading|error`).
- Low-confidence states from real fixtures: scenario 3 at 31% with owner unknown, scenario 6 at 58%.
- An AI tag with confidence on every AI output, and the person and time on every human action.

Test suite: 89 files, 537 tests, Vitest and Testing Library. Every component has its own test file next to it.

## How to run

```bash
cd frontend
npm install
npm run dev -- -p 3100        # open http://localhost:3100 (redirects to /en/console)
npm test                      # unit tests
BASE=http://localhost:3100 node scripts/scenario5-walk.mjs   # replays the demo, saves screenshots/scenario-5
BASE=http://localhost:3100 OUT=../screenshots node scripts/screenshots.mjs   # every screen, EN and AR
```

Demo state lives in `localStorage` (`caserelay-demo-v1`). Press Shift+D for the presenter panel and use **Reset demo** to start over.

## Click-path: Scenario 5 (eSIM, Nova)

Captured with no reloads in `screenshots/scenario-5/`. The walk-through uses two tabs:

1. `/ar/chat` at 390px. The customer writes in Arabic that the eSIM won't download, enters the phone number and OTP `482916`, and picks "5G unlimited eSIM". The case opens, and L0 promises updates in Arabic. (shots 01–04)
2. `/en/console`. Select the new "eSIM profile download fails" case. L1 runs its five steps, then the **L1 verdict** appears: Nova's SM-DP+ server, 92%, with trace, logs and metric evidence. (05–06)
3. Presenter panel (Shift+D): **+20**. Twenty more customers report the fault, and L1 groups all 21 into incident INC-0413. (07)
4. **Approve and send** (or press A twice). The rail confirms "21 customers told in their own language", and the case is sent to Nova. (08)
5. **Incident.** The SLA timer runs. Nova's agent, set to auto in the presenter, picks the case up over MCP and posts the fix. The timer stops ("Stopped after 18s"), and every customer row shows Fixed and Fix sent. (09–10)
6. The chat tab now shows two status updates in Arabic: the cause, then the fix. The tracker reads "Fixed". (11)
7. Switch to العربية. The incident, Nova's portal and the scorecard are all mirrored. (12–14)

## Must-pass checks

All six passed in round 3 and the final review: no RTL breaks, WCAG AA contrast, a keyboard-operable console, no order IDs to customers, confidence on every AI output, and no customer message without human approval. The final review also found 2 P1s and 7 P2s, all fixed and tested: no flash when the open case joined an incident, English tab titles on Arabic routes, a staff toast showing on the customer chat, and smaller motion, icon, copy and keyboard details. Evidence is in `REVIEW-LOG.md`.

## Known gaps

- **Mock agents can race across tabs.** Every tab runs the mock timers, so two tabs can both advance the same case. The Scenario 5 walk-through used two tabs and didn't hit it, but present from one tab and use the presenter bar's links.
- **Evidence doesn't change after a reroute.** It still shows the scenario's trace; the real L1 would re-investigate.
- **Turning Nova's agent auto mode on or off isn't logged.** It's a presenter control.
- **Polish gaps:**
  - Error states drop the shell chrome.
  - The incidents table is tight at 1280px.
  - Avatar initials stay Latin in Arabic.
  - The presenter pill shows in the chat.
- **Not verified:** screen-reader output on real assistive tech, real mobile browsers, performance on a mid-range phone, and widths other than 1440 and 390.
- **Brand:** Soob's brand is unknown. Colours are placeholders, swapped in one place (`--color-accent*` in `globals.css`).

## Wiring the real backend

The mocks sit behind seams that match the real services. Replace each one and keep the UI as it is.

| Service | Today (mock) | Next step |
|---|---|---|
| **Case engine** | `src/data/engine.ts`: pure transitions such as `approve`, `reject`, `reassign`, `spawnCustomers`, `postFix` and `markFixed`, called by the zustand store. | Build the same transitions as FastAPI routes. The types in `src/data/types.ts` (`Case`, `Verdict`, `Evidence`, `HumanAction`, `TimelineEvent`) become the API schema. Swap the store's calls for fetches, and replace `tick` with server pushes (SSE). |
| **L1 investigator** | Scripted `InvestigationStep`s and verdicts in `src/data/scenarios.ts`. | Run an agent that pulls the order, traces and service health, and returns `{owner, confidence, summary, evidence}`. Stream each step over SSE into `InvestigatingSteps`. Grouping becomes a server-side similarity check on verdict and error signature. |
| **Logfire** | `logfireUrl()` in `features/console/EvidencePanel.tsx` builds links. The trace, logs and metric are fixtures. | Query Logfire by trace ID for spans, logs and metrics. Keep the deep links. Write L1's own calls to Logfire too, so the evidence is auditable. |
| **L0 front door** | `l0Reply()` in `features/chat/conversation.ts`: rules for phone, order matching and next turn. `DEMO_OTP` stands in for SMS. | Put an LLM behind `l0Reply` with the same inputs and outputs, a real SMS OTP provider, and the order API. Keep the rule that order IDs never go to the customer, on the server too. |
| **HUMAIN voice** | `startCall()` in `features/chat/voice.ts` plays a scripted call on timers and emits transcript events. | Replace `startCall` with a HUMAIN streaming session that emits the same `TranscriptLine` events, so `CallView` stays as it is. |
| **MCP server** | `features/aggregator/McpToolList.tsx` lists the contract. The tools are `list_open_cases`, `get_case`, `get_evidence`, `update_status` and `post_fix`; the pushed events are `notify_new_case` and `reminder`. The agent is simulated in `engine.ts`. | Expose those tools from the backend as an MCP server with a token per aggregator, scoped to that aggregator's cases only. `post_fix` calls the same transition as the portal. Reminders fire at 50/75/90% of the SLA (`REMINDER_THRESHOLDS`). |
| **Customer updates** | Approved copy in both languages goes into the chat. | Send through each customer's channel (chat, SMS, voice callback) in their language. Messages only go out after an approval event. |

## Where things are

- `PRODUCT.md`: product truth.
- `PLAN.md`: the build plan.
- `DESIGN.md`: the design system.
- `DESIGN-DECISIONS.md`: every call made and why.
- `REVIEW-LOG.md`: review rounds and fixes.
- `screenshots/`: every screen in EN and AR, plus the Scenario 5 walk-through.
