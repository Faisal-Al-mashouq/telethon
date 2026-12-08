# Design gaps: audit and fixes (branch `ajlan/design-gaps`)

Confidential: team only. Four auditors reviewed `origin/main` at `293dbc8`. Their findings overlap,
so they are merged here into 39 gaps. An adversarial verifier then checked the fixes and found three
more on the new customer surface (40 to 42). Each gap is **fixed**, **partly fixed**, **deferred** (with
the answer to give if a judge asks) or **rejected**. Every fix was written test-first. Backend: ruff, format,
ty and pytest (611) are green. Frontend: lint, typecheck and vitest are green, except the two tests
that fail only on Windows because of CRLF line endings (`contentExport`, `engineStory`). Regenerating both
fixtures changes no content, so the golden story is unchanged. `scripts/check_component_tests.py` passes.

The fixes were checked in a running app on ports 3700 and 8700, in both modes:

- **Remote mode** (backend on 8700, no model key): `scripts/scenario5-walk.mjs` passes end to end.
  The Arabic customer chat reaches the phone step, then the case is approved and grouped in the
  English console, Nova fixes it and the customer's tracker shows the fix in Arabic. On main this
  walk timed out at the phone step. A second probe opened two chat windows and drove one of them.
  L0 answered each message once. A double-click on an order sent it once. The chat page called only
  `/api/customer/*`, and no response it got held an `ORD-` or `CR-` ID or a raw phone number. Then
  the probe opened the presenter bar on `/ar/chat`, went from there to the Arabic console (the full
  stream came back) and posted Sahab's fix.
- **Gaps 40 to 42**, rechecked the same way on 3700 and 8700: the Arabic walk passes in both modes,
  and an English chat followed by a voice call opens a chat case and then a voice case, with no
  refused request, in both modes. Against the live backend, ten `{chatReset, escalate}` pairs opened
  no case (422, then 429 once the bucket ran dry); ten `{chatReset, chatStep, escalate}` triples
  opened three cases before the bucket answered 429; the customer's copy of a statement holding
  `0552147731` read `+966 5• ••• ••31`.
- **Local mode** (no backend): the same walk passes. Picking the "5 GB add-on" in the English chat
  opens Scenario 3, and the reviewer sees the customer's later message under the statement.

## Fixed

| # | Sev | Gap | What changed |
|---|-----|-----|--------------|
| 1 | P0 | The rule-based L0 answered the Arabic Scenario 5 complaint with an FAQ and never asked for the phone, so the hero chat stalled. The Arabic text of scenarios 2 and 4 failed the same way. | `l0/rigged.py` widens `_PROBLEM` (ما تتفعل, ما يتحمل, ما يمكن, فشل, للحين, جاري, رفض…). A test runs every seeded complaint, in both languages, through the rules and expects `verify`. |
| 2 | P0 | Each open tab holds an SSE stream, and a browser allows 6 HTTP/1.1 connections per host. With 6 tabs open, every command hung. | `store/demo.ts`: a hidden tab closes its stream and opens it again when shown; the first snapshot brings it up to date. A tab opened in the background waits until it is shown. More than 5 app windows *visible at once* would still hit the limit (see the runbook). |
| 3 | P1 | **The customer chat received the full demo stream** (known gap P1-1, found by all four auditors): every customer's name and raw phone, every order, case and aggregator case. | A new customer-scoped read model in `app/customer_view.py`, exposed as `GET /api/customer/state`, `GET /api/customer/stream` and `POST /api/customer/commands`. It holds the same snapshot shape, cut down to the chat customer's own orders (under the opaque handles `order-1..3`), their one case (as `your-case`, with no verdict, evidence, assignee or actions) and that case's updates. Phone numbers in the chat are masked. The customer endpoint takes only `chatAppend`, `chatStep`, `chatReset` and `escalate`, and maps handles to real order IDs on the server. In remote mode the chat route (`AppProviders` → `hydrateDemo("customer")`) follows only this view. Presenter commands sent from the chat page go to the staff API, but their reply is not taken into the chat's store. Staff screens are unchanged. Local mode is unchanged. |
| 4 | P1 | Any caller could post a fix, or return a case, as *any* aggregator through `/api/commands`, for example Nova closing Sahab's AC-1036 and notifying Sahab's customers. | `commands.invalid_in` returns 422 unless `by == f"{case.aggregator_id}-ops"`. The check lives in the API layer, so the engine and golden parity are unchanged. |
| 5 | P1 | Every chat escalation opened Scenario 5 (Nova eSIM), even for the Sahab top-up or the bundle add-on. | `CHAT_ORDER_SCENARIO` / `chatOrderScenario` in both engines: eSIM → 5, SAR 50 top-up → 1 (payment captured, order not created, Soob), 5 GB add-on → 3 (bundle not applied, owner unknown at 31%). The golden story uses only the eSIM order, so `story.json` and `content.json` regenerate byte for byte, ignoring line endings. |
| 6 | P1 | Two open chat tabs both answered for L0, so each L0 turn appeared twice. | An L0 turn now names the message it answers (`chatAppend.replyTo`) and carries its step in the same change (`chatAppend.step`). A turn for a message the chat has moved past changes nothing (a 200 that keeps the revision). The model's L0 is written by the server, under the store lock (see 7). |
| 7 | P2 | **Anyone could post chat lines as L0** (known gap P2-5, found by three auditors), and a model-written turn re-sent by the client reached the prompt as a fake assistant turn. | `POST /api/customer/l0/reply` now appends L0's answer itself, after an optional `delayMs` typing pause, and only if the chat hasn't moved on. Over HTTP, `chatAppend` takes an `l0` line only as a known scripted `textKey` with no free text (422 otherwise). A follow-up audit found free text could still ride in a scripted line's `vars` (an `l0.codeSent` whose `phone` asked for a card number and PIN) and any widget could be attached. Now each scripted key carries only its own widget (or none) and its own vars: `l0.codeSent` takes `phone` alone, and only a Saudi mobile number (as `normalizePhone` takes it, or as the customer's masked view shows it); every other key takes none. The browser no longer re-sends the model's reply. |
| 8 | P2 | The chat could escalate another customer's order (ORD-70701, which belongs to c01) and open a case for it. | `invalid_in` returns 422 for an escalation of an order that isn't the chat customer's. The customer endpoint also accepts only handles. The server-side OTP is deferred (see 23). |
| 9 | P2 | Chat history had no total cap, so snapshots grew to 1.6 MB and the whole history went to the model on every reply. | The chat now holds at most `MAX_CHAT_TOTAL = 200` messages (409 `demo_full`; start over to clear it). L0 sends the model only the last 30 turns (`MAX_PROMPT_TURNS`). |
| 10 | P2 | Rawabi's and Sahab's cases (scenarios 4 and 6) could never be closed from the UI. | The presenter bar has a **Partner fix** button. It posts the scenario's fix note as `<aggregator>-ops` on the newest open case of a partner with no portal or agent, with en/ar strings. |
| 11 | P2 | L0 tells the customer a follow-up was added to the case "so the team sees it", but no staff view showed it. | The console's customer summary lists, under "Added later in the chat", what the customer wrote after the escalation, masked like the statement. |
| 12 | P2 | A local demo stored yesterday opened with every SLA long overdue. | Local mode starts a fresh demo when the stored one is more than 12 hours old. In remote mode: reset before going on stage (runbook). |
| 13 | P2 | A double tap on the order picker, or a second submit of the phone, sent the message twice in remote mode. | The chat sends one message at a time. Anything submitted while a send is still in flight is ignored. |
| 14 | P2 | CORS allowed exactly one origin, so opening the app as 127.0.0.1, by LAN IP or on a phone left it stuck on the loading skeleton. | `FRONTEND_ORIGIN` accepts a comma-separated list. Production checks each entry (https, or http only for loopback). Documented in `.env.example`. |
| 15 | P2 | The server's command log had no actor. | Each command log line now has `by=`: the aggregator ops person, or the server's signed-in reviewer for reviewer decisions. |
| 16 | P2 | The "Open in Logfire" links pointed at a Logfire project that doesn't exist (a sign-in wall in the middle of the demo). | The evidence panel says "Sample telemetry. In production, each opens in Logfire." in both languages, and has no dead link. |
| 17 | P2 | A verdict the aggregator returned as "not ours" still counted toward L1's accuracy. | `selectors.scorecard` no longer counts a case with a `returned` action as kept. |
| 18 | P2 | Unauthenticated customers can drain the model quota through `/l0/reply`. | The customer L0 model runs on a `CallBudget` of 30 calls a minute across all visitors. Past it, L0 answers by its rules until the minute rolls over. |
| 19 | P3 | L1 polling started a new request every second, with no check for one already in flight. | `useL1Run` waits for each answer before asking again. |
| 20 | P3 | The agents page named invented models ("relay-investigator v2.7"). | It shows `gpt-oss-120b · OpenAI-compatible API`, the backend's default. |
| 40 | P2 | The customer view copied the escalated case's `statement.text` unmasked, so a phone number typed into the complaint reached the customer stream, and the next visitor of the one shared chat. | `customer_view` masks phone numbers in the statement the same way as in the chat messages (`mask_phones`). The tracker reads only the statement's locale, so the shape is unchanged. Tested with the chat customer's own number in the complaint, in the view and through `POST /api/customer/commands`. |
| 41 | P2 | Anyone could flood the staff queue through the customer API: repeating `{chatReset, escalate}` on `/api/customer/commands` opened a case each time, until the demo answered 409 `demo_full`. | Two limits. (a) The customer endpoint accepts `escalate` only when the chat is at its `order` step, that is after verification and an order pick (422 before; `escalated` stays allowed so a second tab's escalation is the same no-op as before). The check runs under the store lock, against the state the command applies to. The staff API is unchanged, so the presenter and the golden story still escalate directly. The voice call moves the chat to `order` before it escalates, since the call verifies the caller by their number and they confirm the order. (b) Every `POST /api/customer/commands` takes tokens from one global `TokenBucket` (`app/rate_limit.py`): a burst of 80, refilled at 60 a minute. An escalation costs 10, any other command 1. Past it: 429 with `Retry-After`, and nothing changes. A whole chat with two tabs open costs about 33, so two visitors back to back fit. **Honest limit:** the step is still the client's claim (`chatStep` can set it, see 23), so a scripted flood that sends `chatReset, chatStep, escalate` is bounded by the bucket, not stopped: about 6 cases in the first burst, then at most 5 a minute. The bucket is global, so a flood also slows real customers until it stops. |
| 42 | P3 | The client chose the number in L0's `l0.codeSent` line ("we sent a code to {phone}"). | On the customer endpoint the server fills `{phone}` with the last Saudi mobile number the customer typed into the chat, whatever the client sent. With no number in the chat yet, the line is refused (422). |
| 21 | P3 | The front end sent no security headers. | Every page now sends `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. **Not done:** `frame-ancestors` / `X-Frame-Options`, left open on purpose in case the pitch embeds a live screen. Add `frame-ancestors 'self'` after the demo. |

## Deferred (with the answer to give)

| # | Sev | Gap | Why not now / answer if asked |
|---|-----|-----|-----------------------------|
| 22 | P1 | **Staff and demo APIs have no authentication. This is the main open item.** Anyone who can reach the backend can call `/api/state`, `/api/stream` and `/api/commands`: read every customer's name, phone, order and case, approve, reject, reset the demo or spawn cases. The customer-side fixes (3, 40 to 42) do nothing for these routes. Every approval is stamped with `CURRENT_REVIEWER`. | Too large to build safely before the demo. **Demo day:** keep the backend on localhost, on the presenter's machine. If judges use the chat on their own phones, put a reverse proxy in front that forwards only `/api/customer/*` (and `/api/health`), never `/api/state`, `/api/stream` or `/api/commands`. The customer surface is fully separate under that prefix, so the chat works through such a proxy. Don't call the staff side secured in Q&A. **Roadmap:** staff SSO (OIDC, e.g. Keycloak or Entra) with reviewer, lead and presenter roles; the actor taken from the verified token, never from config; reset, trigger and spawn limited to the presenter role; rate limits on the model-backed routes. |
| 23 | P2 | Customer identity is checked in the browser only. The OTP is a constant in the JS bundle and `chatStep` can skip verification. | The escalation itself is now held to the chat customer's own orders (8), needs the chat at its order step, and is rate limited (41). The step is still the client's claim. **Roadmap:** issue and verify the OTP on the server through a Saudi SMS gateway (Unifonic or Taqnyat), or use Nafath for high-risk actions. Issue a short-lived customer session that scopes chat, tracker and orders, and refuse a step past `code` until verified. Call the demo code a mock in Q&A. |
| 24 | P1 | **The Nova portal has no tenancy.** It reads the full stream, Rawabi's and Sahab's cases included, and posts through `/api/commands`. | Cross-tenant *writes* are now refused (4). **Answer:** the portal page stands in for the partner's own system. The real partner contract is the token-scoped API, `/api/aggregator/*`: scoped to one aggregator, with customers masked. Show it. **Roadmap:** the portal reads and writes only through that API, with its token, through a per-aggregator stream. |
| 25 | P2 | Staff masking is only in the UI: raw phones reach every staff tab, so "reveal is logged" is cosmetic. | **Roadmap:** staff projections masked on the server; reveal becomes a server call that returns the clear value and writes the audit entry. The customer side is now masked on the server (3). |
| 26 | P2 | One shared chat session for everyone. The state lives in one process, and every change sends the whole snapshot to every tab. | Inherent in the demo design. **Roadmap:** an event-sourced case log in Postgres (each command is an event, and that log is also the audit trail), projections per tenant and per case, chat sessions keyed to a verified customer, and deltas over Redis or NATS pub/sub so API workers scale out without state. The engine is pure and every change is a Command, which already fits event sourcing. |
| 27 | P2 | The audit trail lives only in `DemoData` and a reset erases it. | The log now names the actor (15). **Roadmap:** an append-only audit store tied to the SSO identity, outside the demo state. |
| 28 | P2 | A rejected case leaves the customer at "Finding the cause" with no update. | Needs a new customer status and notification in both engines plus a golden regeneration: too risky now. **Answer:** a rejection hands the case back to the human support queue, which contacts the customer. |
| 29 | P2 | An aggregator's `post_fix`, or its agent's, tells every customer "fixed" without Soob checking. | A change to the parity-locked engine. **Roadmap:** fix verification. L1 re-runs the failing probe or metric (for example, the eSIM release rate is back to normal), or a reviewer confirms, before the "fixed" notice goes out. If the check fails, the case reopens against the same SLA. |
| 30 | P2 | The AI tag on queue, overview and incident rows shows no confidence. | The calm redesign hides the confidence in rows on purpose, and tests pin that. Confidence shows inside the case. Changing it is a team design call. Suggested: colour the row tag by level (warning or danger) with the level in its aria-label, and keep the percentage inside. |
| 31 | P2 | The "AI accuracy" on the Overview and Agents pages comes mostly from seeded history, with no "Sample data" label (the scorecard has one). | Returned verdicts no longer count (17). The label was left off the Overview strip to avoid a merge conflict with the Sentinel overview work. **Answer:** accuracy means the owner was confirmed by the fix (kept, not returned, fixed by the named owner); the 30-day history is seeded. |
| 32 | P2 | No evaluation harness for the live L1 model. | **Roadmap:** a script that runs `investigate()` N times per labelled scenario and reports the owner-match rate (using `L1Verdict.matches_case`), the gated and fallback rates and confidence calibration, plus an L0 red-team set. Then quote a measured number in the pitch. |
| 33 | P2 | Data residency and PDPL: L0 and L1 send customer text to a US-hosted model endpoint, and `STATE_FILE` is plaintext. | **Answer:** the model sits behind one OpenAI-compatible seam (`L0_BASE_URL` / `L0_MODEL`), so in-Kingdom hosting is a config change: HUMAIN ALLaM, a KSA cloud region, or gpt-oss self-hosted. Phone numbers are already scrubbed from prompts. **Roadmap:** redact names, encrypt at rest, set a retention TTL, support erasure. Don't claim residency today. |
| 34 | P2 | The MCP surface: no MCP transport; static bearer tokens with no scopes, expiry or rate limit; onboarding an aggregator needs a deploy. | **Roadmap:** a real MCP server over streamable HTTP wrapping these routes, with the MCP spec's OAuth 2.1 (client credentials per aggregator, short-lived tokens, scopes such as `read:cases`, `write:status` and `write:fix`), per-tenant rate limits, the aggregator registry in a database, and optional mTLS. The tenant scoping in `_own_case` and the masking are good talking points. |
| 35 | P2 | No real BSS, OSS, ITSM or observability integration; L1's tools read fixtures. | **Answer:** L1's tools are the integration seam: the same signatures sit in front of OTel or Logfire, order and billing, SM-DP+ ES2+, MNP clearing, the payment gateway and a ServiceNow webhook. |
| 36 | P3 | Tracker and L0 wording assume a partner is fixing the fault, even for Soob- or customer-owned cases. | Owner-specific strings in both locales and in L0's status context. Small, but it touches the shared chat copy in two languages. **Roadmap item.** |
| 37 | P3 | An edited verdict description is stored as the same text in both languages. | Changes the Command shape and parity. Post-demo: store the authoring locale and show "written in English" in the other locale. |
| 38 | P3 | No service observability: no metrics or tracing, and health doesn't reflect the ticker. | **Roadmap:** OTel for FastAPI and httpx, a `/metrics` endpoint, and readiness that covers ticker liveness and state-writer errors. |
| 39 | P2 | A backend restart wipes the live demo: there is no `STATE_FILE` by default, and the documented command uses `--reload`. | Runbook only (below). `STATE_FILE` already writes atomically. |

## Rejected or narrowed

- **"The bare AI tag styles L1's call as high confidence"**: narrowed. Without a confidence, the
  tag uses the calm default style. It shows no "high" label and no percentage. Only the internal
  `data-level` attribute says `high`. The real question is whether rows should show confidence at all
  (30).
- **Line numbers in the findings** (`demo.py:197-251`, `investigations.py:823`, `settings.py:1061`)
  don't match main at 293dbc8. The behaviour they describe was confirmed all the same.

## Demo-day runbook

1. Run the backend without `--reload` and with a state file:
   `cd backend && STATE_FILE=./var/state.json FRONTEND_ORIGIN=http://localhost:3100,http://127.0.0.1:3100 uv run --env-file ../.env uvicorn app.main:app --port 8000 --timeout-graceful-shutdown 1`.
   For a phone on the LAN, add `http://<laptop-ip>:3100` to `FRONTEND_ORIGIN` and build the front end with
   `NEXT_PUBLIC_CASERELAY_API_URL=http://<laptop-ip>:8000`. That opens the staff API to everyone on
   that network (see 4): on a shared venue network, use the proxy instead.
2. **Reset the demo within 5 minutes of going on stage.** The seeded SLA clocks run from the moment the
   demo was seeded, and a persisted state keeps its old timestamps.
3. Keep at most 5 app windows *visible* at the same time. Hidden tabs no longer hold a connection.
4. Keep the backend on localhost, on the presenter's machine. The staff API (`/api/state`,
   `/api/stream`, `/api/commands`) has no authentication (22). If judges use the chat on their own
   phones, expose only `/api/customer/*` through a proxy.
5. With a model key set, L0 makes at most 30 model calls a minute. Past that, the rule-based L0
   answers, and it now handles every seeded complaint in both languages.
6. The customer commands share one bucket (41). If a chat shows "Something didn't go through" after
   heavy rehearsal clicking, wait a few seconds and press "Try again".
