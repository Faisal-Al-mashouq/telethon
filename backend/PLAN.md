# CaseRelay backend: plan

Internal to the team. The CaseRelay idea is confidential.

The front end is finished and runs on a local mock engine. This plan moves that engine behind a real
FastAPI service without changing what any screen shows. It covers what the backend owns, how it maps
to the PRD, the front end and the mock data, and how we prove the two halves agree.

## 1. Stack (decided)

| Layer | Choice | Why |
|---|---|---|
| Language and packaging | Python 3.13, `uv` | Already set by CLAUDE.md and CI (`uv sync --locked`). |
| Web framework | FastAPI 0.165 (`fastapi[standard]`) | The repo's `fastapi` skill. It gives Pydantic models, `Annotated` dependencies and built-in SSE (`fastapi.sse.EventSourceResponse`). |
| Schemas | Pydantic v2, camelCase aliases | The JSON on the wire matches `frontend/src/data/types.ts` key for key. |
| Real-time | Server-Sent Events | The server pushes one update stream to every open tab. This replaces the browser timers and fixes the "mock agents race across tabs" gap in REPORT.md. |
| Storage | In memory, one process | It is a demo, and restarting resets it. SQLModel (the skill's pick) is the next step if we need persistence. |
| Quality | `ruff`, `ty`, `pytest`, FastAPI `TestClient` | These are already enforced by the CI backend job, which switches on once `backend/pyproject.toml` exists. |

**Not in this PR:**
- **LLM adapters for L0 and L1.** The model provider is still a team TODO. The engine keeps L1 behind the scripted scenarios, and a later PR adds a second adapter (an LLM) behind the same function.
- **The real MCP transport.** The tool contract is exposed over HTTP now. Wrapping it in an MCP server is a small follow-up.
- **The HUMAIN voice service.**

## 2. Shape

```
frontend (Next.js)                         backend (FastAPI)
┌──────────────────────────┐               ┌──────────────────────────────────────┐
│ screens ─ useDemo store  │  POST         │ routes/demo.py                       │
│            │             │  /api/commands│   POST /api/commands ─┐              │
│   dispatch(Command)      ├──────────────►│   GET  /api/state     │              │
│    ├ local: runCommand() │               │   GET  /api/stream ◄──┤ SSE snapshot │
│    └ remote: api.send()  │◄──────────────┤                       ▼              │
│   data ← SSE snapshot    │  SSE          │ store.py  DemoStore (lock, ticker,   │
└──────────────────────────┘               │           subscribers)               │
                                           │   └ domain/commands.py run_command() │
aggregator agent / portal ── bearer ──────►│ routes/aggregator.py (MCP tool set)  │
customer chat ─────────────────────────────►│ routes/customer.py (no order IDs)    │
                                           │ domain/engine.py  (port of engine.ts)│
                                           │ domain/content.py ← seed/content.json│
                                           └──────────────────────────────────────┘
```

There is one **seam** on each side, and both use the same `Command` union:
- **Front end:** `dispatch(command)` in the store. The local adapter (today's engine) and the remote adapter (HTTP plus SSE) both sit behind it. Nothing changes in any of the 34 screens that read the store.
- **Back end:** `run_command(data, command, now)` in `domain/commands.py`. The API, the ticker and the parity tests all go through it.

## 3. One source of truth for content and rules

Two things could drift between TypeScript and Python. Generated files stop both from drifting.

1. **Content:** the scenarios, fixtures, people, aggregators, seed cases and customer message templates.
   - It stays authored in TypeScript, next to the UI.
   - `frontend/src/data/contentExport.ts` builds one JSON document from it.
   - That document is committed as `backend/app/seed/content.json`.
   - A front-end test fails when the committed file is stale. Regenerate it with `UPDATE_BACKEND_FIXTURES=1 npm test -- contentExport`.
2. **Rules:** `frontend/src/data/engineStory.ts` scripts a full demo as a list of `Command`s and clock ticks:
   - every scenario
   - spawn 20
   - grouping into an incident
   - approve, edit, reject and reassign
   - reveal
   - SLA reminders at 50/75/90%
   - the aggregator agent's MCP steps and its fix
   - manual fixes
   - chat escalation
   - reset

   It runs the story on the TypeScript engine and commits every intermediate `DemoData` to `backend/tests/golden/story.json`. The Python test replays the same commands on `run_command` and must match every snapshot exactly. A front-end test keeps the golden file current.

This is the main correctness check: the Python engine is right exactly when it reproduces the TypeScript engine's states.

## 4. PRD → backend

| PRD requirement (PRODUCT.md) | Where the backend enforces it |
|---|---|
| L0 verifies by phone OTP and finds the order without an order ID | `escalate` command, using the same rules as `escalateFromChat`. `routes/customer.py` serves the customer's tracker, and a test walks every response to prove no `orderId` or `ORD-` value appears. |
| L1 returns owner, confidence, evidence and description, and groups same-cause cases | `engine.tick` finishes investigations and groups them into incidents (a port of `group`). Evidence comes from `content.json` scenarios. |
| **Nothing leaves Soob without a human's approval** | Only `approve` creates an `AggregatorCase`. Customer notifications only go to cases an approval covers: the approval itself, a late case joining an incident that is already approved, and a fix on an approved case. The parity story asserts the first rule, and a dedicated test will assert the second. |
| Approve, edit, reject with a reason, reassign | Commands with Pydantic validation (non-empty reason, known assignee, valid owner). |
| Human actions show who and when | The server stamps `by` (the demo reviewer from content) and `at` (server clock). The client can't forge either. |
| Aggregator portal and MCP, with an SLA timer, reminders at 50/75/90% and a scorecard | `routes/aggregator.py` exposes the MCP tool contract `list_open_cases`, `get_case`, `get_evidence`, `update_status` and `post_fix`. A bearer token per aggregator (`AGGREGATOR_TOKENS`) limits it to that aggregator's cases. Reminders and agent steps run in `tick`. |
| Staff views mask personal data by default | Aggregator responses mask names and phones (`privacy.py`, a port of `lib/mask.ts`). The staff snapshot stays whole, because the console masks on screen and logs a reveal as a `revealed` action. That matches the current UI. |
| Customers never see order IDs | Enforced in `routes/customer.py` and covered by its test. |
| Every customer gets an update in their own language | `notifications` are written by `approve` and `postFix` from the same templates as `customerMessages.ts`. |

## 5. Front end and mock data → backend

| Front end today | Backend |
|---|---|
| `src/data/types.ts`, `state.ts` | `app/domain/types.py`: Pydantic models that use the same field names (camelCase alias) |
| `src/data/scenarios.ts`, `fixtures.ts` | `app/seed/content.json`, generated, then loaded by `app/domain/content.py` |
| `src/data/engine.ts`, plus `stageAt` and `caseGroup` from `selectors.ts`, plus `customerMessages.ts` | `app/domain/engine.py` |
| Store actions (`approve`, `spawn`, …) | `Command` union: `frontend/src/data/commands.ts` ↔ `app/domain/commands.py` |
| `tick()` on a one-second browser timer | Server ticker started in `lifespan`. Changes are broadcast over SSE. |
| `localStorage` and cross-tab sync | Server memory plus `GET /api/stream`. |
| Presenter timer and presenter-open state | They stay in the browser, because they are UI state. |
| Agent settings (`store/agentConfig.ts`) | They stay in the browser in this PR. The engine doesn't read them yet, on either side. |

**Commands.** Each one maps to an engine function with the same arguments the store passes today:

| Group | Commands |
|---|---|
| Scenarios | `trigger`, `spawn` |
| Chat | `escalate`, `chatAppend`, `chatStep`, `chatReset` |
| Case decisions | `approve`, `edit`, `reject`, `reassign`, `reveal`, `markFixed` |
| Aggregator and demo | `postFix`, `setAgentAuto`, `reset` |

`tick` is not a command. Only the server's clock calls it.

## 6. API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Liveness. |
| GET | `/api/state` | The full `DemoData` snapshot. |
| POST | `/api/commands` | Body: one `Command` (discriminated on `type`). Applies it and returns the new snapshot. 404 for an unknown case, 422 for invalid input. |
| GET | `/api/stream` | SSE. Sends a `snapshot` event on connect and after every change, plus a keep-alive comment. |
| GET | `/api/aggregator/cases` | MCP `list_open_cases`, using the bearer token's aggregator. |
| GET | `/api/aggregator/cases/{id}` | `get_case`, with masked customer data. |
| GET | `/api/aggregator/cases/{id}/evidence` | `get_evidence`. |
| POST | `/api/aggregator/cases/{id}/status` | `update_status`: acknowledged or fixing. |
| POST | `/api/aggregator/cases/{id}/fix` | `post_fix`. It calls the same transition as the portal and stops the SLA clock. |
| GET | `/api/customer/tracker` | The chat customer's status and updates, with no order IDs. |

Every MCP call is written to `mcpLog`, the same as the simulated agent, so the MCP page shows real calls.

## 7. Configuration

All configuration is read once, in `app/settings.py`, and listed in `.env.example`:

| Variable | Side | Purpose |
|---|---|---|
| `FRONTEND_ORIGIN` | Backend | CORS origin. Default `http://localhost:3100`. |
| `AGGREGATOR_TOKENS` | Backend | `nova:<token>,rawabi:<token>`. Placeholder values only. |
| `TICK_SECONDS` | Backend | Ticker interval. Default 1. |
| `NEXT_PUBLIC_CASERELAY_API_URL` | Front end | When set, the store runs remote. When unset, it runs today's local engine, so the tests and the offline demo are unchanged. |

## 8. Build order (test first, one vertical slice at a time)

1. **Contracts (front end):** `commands.ts` with `runCommand`, then `contentExport.ts` and `engineStory.ts`, then generate `content.json` and `story.json`.
2. **Domain (back end):**
   - scaffold `backend/` (`uv init`, `uv add 'fastapi[standard]'`, `uv add --dev ruff ty pytest`)
   - `types.py`
   - `content.py`
   - `engine.py` and `commands.py`, slice by slice, until `story.json` replays exactly
3. **Service (back end):** `privacy.py`, `settings.py`, `store.py` (lock, ticker, subscribers), the routes for demo, aggregator and customer, then `main.py` (`create_app`, lifespan, CORS).
4. **Remote mode (front end):** `api.ts` (`send` and `subscribe`, using injected `fetch` and `EventSource`), then `store/demo.ts` dispatching through the local or remote adapter, then `hydrateDemo` in remote mode.
5. **End to end:** run both. Replay `scripts/scenario5-walk.mjs` against remote mode, with two tabs open and no race.

**Seams under test:**

| Seam | What it catches | What it misses |
|---|---|---|
| `run_command` / `runCommand` (golden parity) | Any rule drift between the languages | Rules both engines get wrong in the same way |
| HTTP routes, via `TestClient` | Validation, status codes, scoping, masking and SSE framing | Browser EventSource reconnects |
| `api.ts` with a fake fetch and EventSource | Request shapes and snapshot handling | The real network |
| Store in remote mode with a fake api | The screens' contract is unchanged | Nothing beyond the store |

## 9. Done when

- [ ] Backend: `uv run ruff check .`, `ruff format --check .`, `ty check`, `pytest` and `pip-audit` are all clean.
- [ ] Front end: `npm test`, `lint`, `format:check` and `typecheck` are all clean.
- [ ] `scripts/check_component_tests.py` reports OK.
- [ ] `story.json` replays exactly in Python.
- [ ] No response from the customer routes contains an order ID. Aggregator routes only return that aggregator's cases, with masked PII.
- [ ] With `NEXT_PUBLIC_CASERELAY_API_URL` set, the Scenario 5 walk passes against the backend.
- [ ] An isolated reviewer has rerun everything and its findings are fixed.
- [ ] CLAUDE.md's stack table and commands are updated, and `.env.example` lists the new variables.
