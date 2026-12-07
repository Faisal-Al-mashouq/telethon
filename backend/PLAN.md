# CaseRelay backend: plan

Internal to the team. The CaseRelay idea is confidential.

> **Status: built and merged** (PR #5, 7 Dec 2026). Every box in §9 is ticked. The sections below
> describe the backend as it is; `REPORT.md` has the project-wide picture.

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
| Storage | In memory, one process; optionally saved to `STATE_FILE` | It is a demo. With `STATE_FILE` set it survives restarts (§10). SQLModel (the skill's pick) is the next step if we need a database. |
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
| GET | `/api/state` | The full `DemoData` snapshot, with its revision in `X-State-Revision`. |
| POST | `/api/commands` | Body: one `Command` (discriminated on `type`). Applies it and returns the new snapshot, with its revision in `X-State-Revision`. Refusals below. |
| GET | `/api/stream` | SSE. Sends a `snapshot` event on connect and after every change, each with its revision as `id`, plus a keep-alive comment. The first event carries `retry: 2000`. The stream ends after `STREAM_MAX_SECONDS` and the browser reconnects. |
| GET | `/api/aggregator/cases` | MCP `list_open_cases`, using the bearer token's aggregator. |
| GET | `/api/aggregator/cases/{id}` | `get_case`, with masked customer data. |
| GET | `/api/aggregator/cases/{id}/evidence` | `get_evidence`. |
| POST | `/api/aggregator/cases/{id}/status` | `update_status`: acknowledged or fixing. |
| POST | `/api/aggregator/cases/{id}/fix` | `post_fix`. It calls the same transition as the portal and stops the SLA clock. |
| GET | `/api/customer/tracker` | The chat customer's status and updates, with no order IDs. |

Every MCP call is written to `mcpLog`, the same as the simulated agent, so the MCP page shows real calls.
Two exceptions keep a polling agent from growing the state: a read (`list_open_cases`, `get_case`,
`get_evidence`) that repeats one already in the log from the last 30 seconds (same tool, case and
summary) is answered but not logged again, and changes nothing, so no snapshot is broadcast. And
the API's own calls keep only the newest 200 log entries. `engine.ts` has no cap; the engine's own
entries (`notify_new_case`, an agent's fix) stay uncapped so the story replays exactly, and are
bounded by the case ceiling.

**Command refusals.** Every refusal is `{"detail": "..."}` and changes nothing, revision included.

| Status | When |
|---|---|
| 404 | The command names a case, aggregator case or order the demo doesn't have. |
| 422 | Invalid input (FastAPI's list of errors), or an `edit` that routes a case to `aggregator` without naming one when the case has none (it could never be approved). |
| 409 | A decision the case has moved past, so the engine changed nothing: `approve`, `edit` or `reject` on a case not in review (or `approve` with no owner to send it to), `markFixed` on a case not with Soob or the customer, `postFix` on a fixed case. Also any command that would take the demo past 500 cases: that body adds `"code": "demo_full"`, since only a reset helps. |

`setAgentAuto` with its current value, `reveal`, and the chat commands that are already in place
(`chatStep` to the current step, `chatReset` on a fresh chat, `escalate` once the chat has a case)
stay a 200 that keeps the revision.

**Input limits.** Free text (`escalate` text, reject reason, edit description, fix note in either
language, chat message text) is at most 2000 characters, and the escalation text, reject reason and
fix notes must not be blank. A `chatAppend` carries at most 20 messages; a `spawn` at most 50 cases.
`postFix.by` must be an aggregator's ops person (`<aggregator>-ops`).

**State revision.** The store counts its states: 1 for the state the server started from, one more
for every change (any command or tick that changes the data, `reset` included). A command that
changes nothing keeps the revision. The number is read under the store's lock together with the data
it describes, so a header or event `id` always matches its body. CORS exposes `X-State-Revision` to
the browser. Without `STATE_FILE`, a restart starts again at 1; with it, the count carries on.

**Request limits and errors.** Bodies over 64 KiB get a 413 `{"detail": "Request body over the
64 KiB limit"}`, whether the size is declared in `Content-Length` or found while reading a chunked
body. It carries the CORS headers, so the front end can read it, and is logged at info, never as an
error. Every response carries
`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`, and
`/api` responses carry `Cache-Control: no-store` (the stream keeps its own `no-cache`). An unhandled
error is logged with its traceback and answered with a 500 `{"detail": "Internal server error"}`.

## 7. Configuration

All configuration is read once, in `app/settings.py`, and listed in `.env.example`. Blank counts as unset.

| Variable | Side | Purpose |
|---|---|---|
| `ENVIRONMENT` | Backend | `development` (default) or `production`. See §10 for what production enforces. |
| `FRONTEND_ORIGIN` | Backend | CORS origin. Default `http://localhost:3100` in development; production needs it set. |
| `AGGREGATOR_TOKENS` | Backend | `nova:<token>,rawabi:<token>`. Placeholder values only in `.env.example`. Production needs at least one. |
| `TICK_SECONDS` | Backend | Ticker interval. Default 1. |
| `LOG_LEVEL` | Backend | `DEBUG`, `INFO` (default), `WARNING`, `ERROR` or `CRITICAL`. |
| `STATE_FILE` | Backend | Path of a JSON file that keeps the demo's state across restarts. Unset (default): memory only. |
| `STREAM_MAX_SECONDS` | Backend | A live stream ends after this long and the browser reconnects. Default 300. |
| `WEB_CONCURRENCY` | Backend | Read only to warn: anything above 1 logs a warning, since the state lives in one process. |
| `NEXT_PUBLIC_CASERELAY_API_URL` | Front end | When set, the store runs remote. When unset, it runs today's local engine, so the tests and the offline demo are unchanged. |

Run it locally from `backend/`:

```bash
uv run --env-file ../.env uvicorn app.main:app --reload --port 8000 --timeout-graceful-shutdown 1
```

`--timeout-graceful-shutdown` matters: an open browser tab holds a stream, and without it a reload or
Ctrl+C waits for that tab. With it, both finish in about a second and a half.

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

- [x] Backend: `uv run ruff check .`, `ruff format --check .`, `ty check`, `pytest` and `pip-audit` are all clean.
- [x] Front end: `npm test`, `lint`, `format:check` and `typecheck` are all clean.
- [x] `scripts/check_component_tests.py` reports OK.
- [x] `story.json` replays exactly in Python.
- [x] No response from the customer routes contains an order ID. Aggregator routes only return that aggregator's cases, with masked PII.
- [x] With `NEXT_PUBLIC_CASERELAY_API_URL` set, the Scenario 5 walk passes against the backend.
- [x] An isolated reviewer has rerun everything and its findings are fixed.
- [x] CLAUDE.md's stack table and commands are updated, and `.env.example` lists the new variables.

## 10. Running in production

**Image.** `backend/Dockerfile` builds a two-stage image: uv (pinned) installs the locked runtime
dependencies, then the app runs from a `python:3.13.x-slim-bookworm` base as a non-root user. Both are
pinned by version tag, not by digest; Dependabot's docker entry proposes updates weekly. Only
`pyproject.toml`, `uv.lock` and `app/` go in (see `.dockerignore`). It sets `ENVIRONMENT=production`,
exposes port 8000 and checks `/api/health` with Python (no curl in the image).

```bash
cd backend
docker build -t caserelay-backend .
docker run --rm -p 8000:8000 --env-file ../.env \
  -e ENVIRONMENT=production -e STATE_FILE=/app/var/state.json \
  -v caserelay-state:/app/var caserelay-backend
```

**One worker, one process.** The demo's state, its revision and every open stream live in the
process's memory. Two workers would be two different demos. The image runs `--workers 1`, and the app
logs a warning if `WEB_CONCURRENCY` is above 1. To run more than one instance, the state would first
have to move to a shared store, with change notifications for the streams.

**Persistence.** With `STATE_FILE` set, the state is saved after every change by one background
writer that only writes the latest state, so a burst of changes costs one write. Each write goes to a
temporary file in the same folder, is synced, then renamed over the old one, so a crash leaves the
old state or the new one, never part of one. Shutdown writes whatever is still pending. On startup a
missing file starts fresh. A file that can't be read as a saved state is moved aside to
`<file>.corrupt-<timestamp>` with a warning, and the demo starts fresh. In Docker, mount a volume on
`/app/var` (the only folder the app user can write).

**Shutdown.** The image runs uvicorn with `--timeout-graceful-shutdown 5`. Open streams are cut after
that, and the browser reconnects to the next instance. Streams also end on their own after
`STREAM_MAX_SECONDS`, so they spread across restarts.

**Production rules** (`ENVIRONMENT=production`; the app refuses to start otherwise):

- `AGGREGATOR_TOKENS` must name at least one aggregator. Every token must be at least 24
  characters and must not contain `change-me`.
- `FRONTEND_ORIGIN` must be set: the development default is never right for a deployed front end.
  It must be `https://...`. Plain `http` is allowed only when it is set explicitly to an exact
  loopback host (`localhost`, `127.0.0.1` or `[::1]`, any port), so the production build can be
  tried locally; only that machine's browser can be that origin. `http://localhost.example.com` is
  refused.
- `/docs`, `/redoc` and `/openapi.json` are not served.

**Bounded state.** Nothing a client can do grows the state without limit: the demo holds at most
500 cases (about 1.75KB each in a snapshot, so under 1MB per stream event), and a command that
would pass that is a 409 until someone resets. Repeated aggregator reads are coalesced and the API's
MCP log entries are capped at 200 (§6). Text inputs and `chatAppend` batches are bounded. Chat
messages and customer notifications still grow with each command a person sends, by at most one
batch each; a reset clears them.

**Behind a proxy.** The image passes `--proxy-headers`, but uvicorn only trusts `X-Forwarded-*` from
the addresses in `FORWARDED_ALLOW_IPS` (default `127.0.0.1`). Set it to the proxy's address. The proxy
must not buffer `/api/stream` (the app sends `X-Accel-Buffering: no` for nginx) and should allow idle
reads longer than the 15-second keep-alive. Terminate TLS at the proxy.

**Logs.** One `key=value` line per record on stderr, uvicorn's included. Each command logs its type,
ids and new revision. Each aggregator call logs the aggregator, tool, case id and outcome. Refused
requests log at info, failures as errors with a single-line traceback. Names, phones, notes and chat
text are never logged, and a test replays the whole story to check that.

**Not production-ready yet:**

- **Staff authentication.** `/api/state`, `/api/commands` and `/api/stream` have no authentication:
  anyone who can reach the API can read every customer's name and phone and act as the reviewer. CORS
  only stops other websites' scripts, not direct calls. This needs an IdP/SSO decision (for example
  OIDC through the operator's identity provider, with the session checked on every route and the
  stream) before real data goes anywhere near it. Until then, keep the API on a private network or
  behind an authenticating proxy.
- **Single instance.** See above. There is no failover.
- **Rate limiting.** There is none on any route, including the aggregator tokens. Add it at the proxy.
- **Token rotation.** Aggregator tokens are static and read at startup. Changing one needs a restart.
- **A command finishing during a forced shutdown** (after the graceful timeout) may not be saved.
