# CaseRelay Sentinel: design (source of truth)

Proactive defect detection and self-healing for Soob. **Confidential, team only.**

This document overrides the spec ("CaseRelay Sentinel — Proactive Defect Detection & Self-Healing").
Where they differ, this wins; every difference is listed in §15. Two engineers build in parallel:

- **Backend engineer** owns `backend/**` (plus `.env.example` and the one settings variable).
- **Frontend engineer** owns `frontend/**` (plus the one line in `.github/test-exempt.txt`).

The only shared surface is the HTTP/SSE contract in §3. Neither side changes it without the other.
Deadline: **done by 10:30 AST on 2026-12-09.** Priority tags: **P0** = needed for the demo path,
**P1** = build after P0 is green, **P2** = only if time is left. Everything not listed is cut (§16).

---

## 0. The idea in one paragraph

CaseRelay today starts when a customer complains. Sentinel starts before that. It watches the
service events Soob already receives (payments, orders, eSIM steps, line and usage feeds from the
aggregators), asserts what must happen next and by when, and opens a **pre-case** the moment an
expected step is overdue. Pre-cases with one root cause collapse into one **incident** with an
owner verdict from a fixed triangulation table (cell vs cohort vs line). Safe, reversible fixes for
small incidents run on their own and are **verified** before anything is called resolved; anything
big, risky or crossing a company boundary waits for a human click. Verified customers get a
bilingual message. The headline: *detected and fixed before anyone contacted support: 0 contacts.*

Principles carried over from `PRODUCT.md`:

1. **A human approves anything that leaves Soob or touches many customers.** Sentinel's own
   approval queue is on the Sentinel page; the demo's "Approve and fix" click is that approval.
2. **Evidence, not just an answer.** Every incident shows its triangulation, cohort numbers,
   linked change, confidence, and the events behind it.
3. **Never claim resolved before verify passes.** Unverified customers get an honest ETA.
4. **Privacy by default.** Hashed subscriber IDs, masked MSISDNs, no content, no internal IDs to
   customers.

Data-source honesty (Soob is a broker, not an operator): Sentinel only sees events Soob's own
services emit plus the feeds its aggregators already share (provisioning status, SM-DP+ download
status, attach and usage rollups, cell-level session counters). It never sees content or
locations finer than a cell. All demo data is synthetic.

---

## 1. Module layout

### 1.1 Backend (`backend/app/sentinel/`, owner: backend)

Sentinel is a **separate module**. It does not import from or change `app/domain/*` (the
parity-locked engine port) except `CamelModel`, `Locale`, `Localized` from `app/domain/types.py`
and `content()` from `app/domain/content.py` (aggregator and people names). It keeps its own state
and its own revision, beside `DemoStore`, never inside `DemoData`.

| File | Contents | P |
|---|---|---|
| `__init__.py` | empty (exempt) | P0 |
| `models.py` | Pydantic `CamelModel`s for every JSON shape in §3 (`SentinelEvent`, `PreCase`, `Incident`, `Playbook`, `SentinelSnapshot`, ...), the `Literal` enums (`EventType`, `RuleId`, `PlaybookId`, `PreCaseStatus`, `IncidentStatus`, `SentinelOwner`, `AttributionBasis`, `DefectId`), and request bodies. Input validation guardrails (§11). | P0 |
| `journeys.py` | `Journey` (a plain `@dataclass(slots=True)`, not Pydantic: 12,000 of them), `CohortKey`, `apply(event, journey)` state machine, flag updates, and the `Expectation` records ("this follow-up is due by T"). | P0 |
| `invariants.py` | The rule registry (`RULES: dict[RuleId, Rule]`: window, severity, trigger type, follow-up type, step owner, cohort dimensions, playbooks) and `due_violations(engine, now)` for Loop A (INV-01, INV-04; INV-02/05 P2). | P0 |
| `cohorts.py` | Loop B and D: rolling cohort stats, seeded baselines, `zscore`, COH-01, cell health (COH-03 check used by attribution), SIL-01 scan, REL-01 change correlation. | P0 |
| `attribution.py` | Loop C: the decision table (§5.1) as a pure function `attribute(signals, rule, linked_change) -> Attribution`, and `confidence(...)` (§5.2). | P0 |
| `incidents.py` | Signature building, grouping, the ≥5 opening rule, blast radius, incident status, titles and evidence text (bilingual). | P0 |
| `playbooks.py` | Registry PB-01..PB-09 (§6), the executor (simulated actions + verify + one retry + escalate), idempotency keys, auto-action policy, blast-radius cap, kill switches. | P0 |
| `notifications.py` | Bilingual templates (§8), MSISDN masking via `app.privacy.mask_phone`, honest ETA, preview builder. | P0 |
| `metrics.py` | The six metrics + live counters (§7), computed from the engine's stores only. | P0 |
| `generator.py` | Seeded synthetic population (12,000 subscribers), the planted defects, the control cohort, the background healthy feed, and the outcome plan (which fixes verify). | P0 |
| `engine.py` | `SentinelEngine`: all state plus `reset`, `ingest`, `inject`, `tick`, `approve`, `set_playbook`, `reject`, `remediate`, `verify`, `snapshot`. Single-threaded; mutable internally; time is always passed in (`now: int` ms). | P0 |
| `runtime.py` | `SentinelRuntime`: the thread-safe wrapper (one `threading.Lock`, revision counter, SSE subscriptions) and `run_sentinel_loop(runtime, interval)`. Mirrors `app/store.py`'s `DemoStore`/`Subscription`/`run_ticker` pattern. | P0 |
| `backend/app/routes/sentinel.py` | `APIRouter(prefix="/api/sentinel")`: every route in §3. Plain `def` routes except the `async` stream, exactly like `routes/demo.py`. | P0 |

Changes outside the module (all small):

- `backend/app/main.py`: `create_app(..., sentinel: SentinelRuntime | None = None)`; builds one from
  settings when not given; `app.state.sentinel = runtime`; in `lifespan` start
  `tg.start_soon(run_sentinel_loop, runtime, FAST_LOOP_S)` and call `runtime.close()` on shutdown;
  add `sentinel` to the router loop. Test in `backend/tests/test_main.py`.
- `backend/app/settings.py`: one new field `sentinel_cost_per_contact_sar: float = 25.0` from env
  `SENTINEL_COST_PER_CONTACT_SAR` (must be > 0). Test in `backend/tests/test_settings.py`; add the
  variable with `25` to `.env.example`.
- No CORS change: every Sentinel write is `POST`, the revision travels in the body.

Tests (every source file has its own test file; names must be `test_<module>.py`):

```
backend/tests/sentinel/__init__.py
backend/tests/sentinel/conftest.py          FakeClock, a fresh engine at T0, helpers
backend/tests/sentinel/test_models.py
backend/tests/sentinel/test_journeys.py
backend/tests/sentinel/test_invariants.py
backend/tests/sentinel/test_cohorts.py
backend/tests/sentinel/test_attribution.py
backend/tests/sentinel/test_incidents.py
backend/tests/sentinel/test_playbooks.py
backend/tests/sentinel/test_notifications.py
backend/tests/sentinel/test_metrics.py
backend/tests/sentinel/test_generator.py
backend/tests/sentinel/test_engine.py
backend/tests/sentinel/test_runtime.py
backend/tests/routes/test_sentinel.py
```

Gate before every push: `uv run ruff check .`, `uv run ruff format --check .`, `uv run ty check`,
`uv run pytest` (all green), and `python scripts/check_component_tests.py` from the repo root.

### 1.2 Frontend (`frontend/src/features/sentinel/`, owner: frontend)

| File | Contents | P |
|---|---|---|
| `app/[lang]/(soob)/sentinel/page.tsx` | `pageTitle("sentinel")` + `<Suspense><SentinelScreen/></Suspense>` (exempt by pattern) | P0 |
| `types.ts` | §3.9 verbatim (type-only; add `frontend/src/features/sentinel/types.ts` to `.github/test-exempt.txt`) | P0 |
| `sentinelApi.ts` | `createSentinelApi(baseUrl, deps)`: `state()`, `inject(defect)`, `reset()`, `approve(incidentId, by)`, `setPlaybook(id, enabled)`, `reject(precaseId)`, `subscribe(onSnapshot, onNotice, onError)`. Reuses `apiBaseUrl()` and `DemoApiError` from `@/data/api`; same timeout and reconnect backoff as `createDemoApi`. | P0 |
| `useSentinel.ts` | zustand store: `{snapshot?, connection: "disabled"\|"connecting"\|"live"\|"reconnecting", selectedIncidentId?, busy: Record<string, boolean>, actions}`. Opens the stream once per page mount; closes on unmount. `connection: "disabled"` when `apiBaseUrl()` is undefined. | P0 |
| `select.ts` | Pure helpers: `selectedIncident(snapshot, id)` (default newest open), `progress(remediation)`, `ownerLabelKey`, `ruleLabelKey`, `sortIncidents`. | P0 |
| `format.ts` | `formatLatency(ms, locale)` ("0.6 s" / "0.6 ث"), `formatSar(value, locale)`, `formatRate(fraction, locale)`, using `@/lib/format`. | P0 |
| `SentinelScreen.tsx` | Page body: local-mode panel, loading skeleton, error, the layout in §10. | P0 |
| `LiveBadge.tsx` | "Live · 21 events/s" dot, or "Reconnecting…". | P0 |
| `CounterTiles.tsx` | The six tiles (§7.3). | P0 |
| `EventTicker.tsx` | Newest 30 events, `role="log"` with `aria-live="off"`, monospace hashed IDs, a coloured mark on violation/fix lines. | P0 |
| `IncidentList.tsx` | Incident cards; click selects. | P0 |
| `IncidentDetail.tsx` | Composes the panels below for the selected incident. | P0 |
| `SentinelOwnerChip.tsx` | `OwnerChip` for soob/aggregator/unknown, plus a neutral chip for `operator`. | P0 |
| `Triangulation.tsx` | Cell / cohort / line columns + the decision-table row that fired. | P0 |
| `LinkedChange.tsx` | The deploy/config change card, or "no change in the 4 h before". | P0 |
| `RemediationPanel.tsx` | Playbooks, approval gate + "Approve and fix N" button, progress bar (verified / retrying / escalated / pending), `HumanStamp` for the approver. | P0 |
| `NotificationPreview.tsx` | AR/EN side by side, counts sent, like `features/incidents/UpdatePreview`. | P0 |
| `PlaybookTable.tsx` | PB-01..09 with risk, auto, verify, kill `Switch`. | P0 |
| `Guardrails.tsx` | The §11 statements, static, bilingual. | P0 |
| `SentinelPresenterGroup.tsx` | Inject buttons + Sentinel reset, rendered inside `PresenterBar` on the Sentinel route. | P0 |
| `CohortTable.tsx` | Cohort comparison rows (rate, baseline, n). | P1 |
| `EvidenceList.tsx` | Evidence claims with times. | P1 |
| `HumanQueue.tsx` | Escalated or blocked pre-cases ("needs a person"). | P1 |
| `SentinelTile.tsx` (in `features/overview/`) | Read-only tile on Overview linking to Sentinel (§9). | P2 |

Every `.ts(x)` above gets a `<Name>.test.ts(x)` next to it. Other frontend changes:

- `components/app/StaffShell.tsx` (+ test): nav item `{ href: "sentinel", key: "nav.sentinel", icon: Radar }`
  between `incidents` and `scorecard`. No badge (cut).
- `components/app/PresenterBar.tsx` (+ test): add `{ key: "go.sentinel", path: "sentinel" }` to
  `surfaces`; when `pathname` contains `/sentinel`, render `<SentinelPresenterGroup/>` in place of
  the scenario buttons and the `+20` spawn button (those would create customer-reported cases).
- `messages/en/sentinel.json`, `messages/ar/sentinel.json` (new namespace, register in
  `i18n/messages.ts`); `common.json` gets `nav.sentinel` and `pageTitle.sentinel`;
  `presenter.json` gets `go.sentinel` and the `sentinel.*` keys (§10.4).
- `src/test/sentinelFixture.ts`: the §3.10 example snapshot as a typed constant, used by tests and
  for building UI before the backend is up (exempt via `frontend/src/test/*`).

Gate: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` (contentExport and
engineStory fail locally on Windows CRLF only; they must not get worse). Always
`export PATH="/c/Users/ajlan/tools/node22:$PATH"` first.

---

## 2. Domain model

All times are **epoch milliseconds** (`int`/`number`), like the rest of the repo. All JSON is
camelCase via `CamelModel` (`exclude_none=True` on responses).

### 2.1 Event (ingested)

```python
EventType = Literal[
    "payment.captured", "order.created", "order.completed",
    "provisioning.started", "provisioning.completed",
    "esim.code_issued", "esim.download_failed", "esim.download_completed",
    "line.enabled", "line.attached", "usage.rollup",
    "session.started", "session.failed", "session.rejected",
    "port.submitted", "port.rejected", "identity.callback",
    "charge.applied", "credit.issued",
    "deploy.completed", "config.changed",
    "notify.sent", "contact.inbound", "ticket.opened",
]

class SentinelEvent(CamelModel):
    event_id: str                      # 1..64 chars; dedupe key
    ts: int                            # when it happened (ms)
    type: EventType
    subscriber_id: str | None = None   # ^[0-9a-f]{16}$ = sha256(msisdn)[:16]; None for deploy/config
    msisdn_masked: str | None = None   # must already be masked: "+966 5• ••• ••31" (app.privacy.mask_phone)
    order_id: str | None = None
    aggregator_id: str | None = None   # "nova" | "rawabi" | "sahab"
    device_model: str | None = None
    firmware: str | None = None
    esim_vendor: str | None = None     # "A" | "B"
    eid: str | None = None             # hashed like subscriber_id
    cell_id: str | None = None         # e.g. "RUH-07"; never coordinates
    region: str | None = None          # "Riyadh" | "Jeddah" | "Dammam" | "Madinah"
    plan_family: str | None = None     # "Data-S" | "Data-XL" | "Unlimited"
    payment_route: str | None = None   # "gw-route-A" | "gw-route-B" | "gw-route-C"
    apn_profile: str | None = None     # "apn-v13" | "apn-v14"
    payload: dict[str, str | int | float | bool] = {}   # ≤ 16 keys, no content (see §11)
```

Ingest stores the event (ring buffer of the newest 5,000 for the ticker/evidence lookups; the
journeys hold everything else), records `ingested_at = now`, and applies it to the subscriber's
journey. A batch is sorted by `ts` before it is applied, so a follow-up in the same batch always
satisfies its expectation. Change events (`deploy.completed`, `config.changed`) go to a change log
with `payload = {"changeId", "owner": "soob"|"nova"|"rawabi"|"sahab", "component", "scopeDim", "scopeValue", "summaryEn", "summaryAr"}`.

### 2.2 Journey and expectations

```python
@dataclass(slots=True)
class Journey:
    subscriber_id: str
    msisdn_masked: str
    language: Locale
    aggregator_id: str
    cohort: CohortKey        # device_model, firmware, esim_vendor, plan_family, region, apn_profile
    cell_id: str
    line_since: int          # line age (SIL-01 needs ≥ 7 days)
    state: str               # ordered|paid|provisioning|provisioned|esim_issued|esim_downloaded|line_enabled|active
    state_entered_at: int
    bundle_active: bool
    charged_at: int | None
    attach_days_7d: int
    sessions_7d: int
    last_session_at: int | None
    step_failures: dict[str, int]   # "esim.download" -> 2, per line/EID
    contacts: int                    # contact.inbound / ticket.opened since the first pre-case
```

When a trigger event arrives, the journey registers an **Expectation**:

| Rule | Trigger | Expected follow-up (same `order_id`, else same subscriber) | Window |
|---|---|---|---|
| INV-01 | `payment.captured` | `order.created` | 60 s |
| INV-02 (P2) | `order.completed` | `provisioning.completed` | 5 min |
| INV-04 | `esim.code_issued` | `esim.download_completed` | 10 min |
| INV-05 (P2) | `esim.download_completed` | `line.enabled` | 2 min |

`overdue_at = trigger.ts + window`. Expectations live in a min-heap by `breach_at` (below), so a
tick only looks at the ones that are due.

### 2.3 PreCase

```python
class PreCase(CamelModel):
    id: str                       # "pc_00001", sequential since reset (deterministic)
    rule_id: RuleId
    subscriber_id: str
    msisdn_masked: str
    language: Locale
    aggregator_id: str
    cohort_key: str               # see §5.3
    severity: int                 # 1 (low) .. 4 (critical); per rule, §5.4
    first_event_at: int           # the trigger event's ts: when the customer was first affected
    breach_at: int                # max(overdue_at, trigger ingested_at): when Sentinel could first know
    detected_at: int              # the tick that opened it
    latency_ms: int               # detected_at - breach_at
    evidence: list[EvidenceItem]  # ≤ 6
    owner: SentinelOwner          # "soob" | "aggregator" | "operator" | "unknown"
    owner_aggregator_id: str | None
    basis: AttributionBasis       # "cell" | "cohort" | "line" | "config" | "none"
    confidence: float
    status: PreCaseStatus         # open|remediating|verifying|resolved|escalated|false_positive
    escalation_reason: Literal["verify_failed", "kill_switch", "needs_human"] | None
    incident_id: str | None
    actions: list[ActionRecord]
    notified: Literal["fixed", "fixing"] | None
```

### 2.4 Incident

```python
class Incident(CamelModel):
    id: str                        # "inc_001", sequential since reset
    signature: str                 # f"{rule_id}|{cohort_key}|{owner_token}", §5.3
    rule_id: RuleId
    title: Localized
    summary: Localized
    cohort_key: str
    cohort: dict[str, str]         # the dimensions, e.g. {"deviceModel": "Pixel 9a", ...}
    status: IncidentStatus         # open|mitigating|resolved
    owner: SentinelOwner
    owner_aggregator_id: str | None
    basis: AttributionBasis
    confidence: float
    first_seen: int                # min first_event_at of its pre-cases
    opened_at: int                 # when count reached 5
    detection_latency_ms: int      # median latency of its pre-cases
    count: int                     # linked pre-cases
    blast_radius: int              # distinct affected subscribers (= count in the demo)
    triangulation: Triangulation
    cohort_comparison: list[CohortRow]
    linked_change: LinkedChange | None
    evidence: list[EvidenceItem]   # ≤ 8, incident level
    remediation: Remediation
    notifications: NotificationPreview
    precase_ids: list[str]         # NOT in the snapshot (too long); only in GET /incidents/{id}
```

An incident object exists internally from its first pre-case but is **published** (snapshot,
`incident.opened`) only once `count >= 5`. Below that, its pre-cases show as standalone in
`recentPrecases`.

---

## 3. API contract (`/api/sentinel/*`)

Conventions as the rest of the API (`CLAUDE.md`): camelCase JSON; errors `{"detail": "..."}` with
`"code"` only where the client must react; 404 unknown id; 409 a decision the state has moved past;
422 validation. No auth (demo, same as `/api/commands`). Body limit is the app's 64 KB.
`approvedBy` must be a person id from `content().people` (the front end sends `CURRENT_REVIEWER`,
`"layla"`), else 422.

### 3.1 Read

| Method | Path | Response | Notes | P |
|---|---|---|---|---|
| GET | `/api/sentinel/state` | 200 `SentinelSnapshot` | Everything the page needs (§3.8). | P0 |
| GET | `/api/sentinel/stream` | SSE (§3.7) | Same lifetime rules as `/api/stream` (`stream_max_seconds`, retry 2000). | P0 |
| GET | `/api/sentinel/metrics` | 200 `{metrics, counters, assumptions}` | Same objects as in the snapshot. | P0 |
| GET | `/api/sentinel/incidents` | 200 `{items: Incident[]}` | Published incidents, newest first. | P1 |
| GET | `/api/sentinel/incidents/{id}` | 200 `Incident & {precaseIds: string[]}` / 404 | | P1 |
| GET | `/api/sentinel/precases?status=&incidentId=&ruleId=&limit=50&offset=0` | 200 `{items: PreCase[], total}` | `limit` 1..200. | P1 |
| GET | `/api/sentinel/precases/{id}` | 200 `PreCase` / 404 | Includes evidence and actions. | P1 |
| GET | `/api/sentinel/playbooks` | 200 `{items: Playbook[]}` | | P1 |

### 3.2 Ingest

`POST /api/sentinel/events` (P1; the demo uses inject)

```json
{ "events": [ { "eventId": "ev-9f2c", "ts": 1765267200000, "type": "payment.captured",
  "subscriberId": "3fa2c1d09b7e4a55", "msisdnMasked": "+966 5• ••• ••31", "orderId": "SB-88213",
  "aggregatorId": "sahab", "paymentRoute": "gw-route-B", "payload": { "amountSar": 115 } } ] }
```

→ `202 {"accepted": 1, "duplicates": 0}`. 1..200 events per call (422 otherwise). A duplicate
`eventId` is counted, not applied. Raw-looking personal data is refused with 422 (§11).

### 3.3 Pre-case actions (P1)

| Method | Path | Body | 200/202 | Errors |
|---|---|---|---|---|
| POST | `/precases/{id}/remediate` | `{"approvedBy": "layla"}` | 202 `PreCase` (attempt queued) | 404; 409 `code: "needs_approval"` if its incident is over the cap (use the incident endpoint); 409 `code: "kill_switch"`; 409 if status is not `open`/`escalated` |
| POST | `/precases/{id}/verify` | none | 200 `PreCase` (verification checked now) | 404; 409 if not `verifying` |
| POST | `/precases/{id}/reject` | `{"by": "layla"}` | 200 `PreCase` (`false_positive`) | 404; 409 if `resolved` or already rejected |

### 3.4 Incident bulk remediation (the approval) (P0)

`POST /api/sentinel/incidents/{id}/playbook` body `{"approvedBy": "layla"}`

→ `202 Incident` with `remediation.state = "running"` and `remediation.approval = {by, at}`.
404 unknown; 409 `{"detail": "...", "code": "kill_switch"}` if any of its playbooks is off;
409 if `remediation.state` is not `awaiting_approval` (already approved, running or done);
422 unknown `approvedBy`.

### 3.5 Playbook kill switch (P0)

`POST /api/sentinel/playbooks/{id}/kill-switch` body `{"enabled": false}` → `200 Playbook`.
Setting the current value again is a 200 that changes nothing (no new revision). 404 unknown id.

### 3.6 Demo control (P0)

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/sentinel/demo/inject` | `{"defect": "payment" \| "esim" \| "silent" \| "control"}` | 202 `{"defect", "events": 194, "at": 1765267200000}`; 409 `code: "already_injected"` (each defect once per reset, so the numbers stay exact); 422 unknown defect |
| POST | `/api/sentinel/demo/reset` | none | 200 `SentinelSnapshot` (fresh seeded population, all state cleared, kill switches on, revision keeps increasing) |

### 3.7 SSE: `GET /api/sentinel/stream`

Every event's `id:` is the Sentinel revision. Payloads are JSON (camelCase).

| Event | When | Payload |
|---|---|---|
| `snapshot` | On connect (first one carries `retry: 2000`), then after every tick or command that changed anything; at most one per tick (coalesced: a slow reader gets the latest) | `SentinelSnapshot` |
| `precase.opened` | A tick opened pre-cases; one per (rule, incident) | `{"ruleId": "INV-01", "count": 37, "incidentId": "inc_001", "at": ...}` |
| `incident.opened` | An incident reached 5 | `{"incidentId", "ruleId", "title": Localized, "owner", "ownerAggregatorId", "blastRadius", "at"}` |
| `action.executed` | A tick executed playbook actions | `{"incidentId", "playbookId": "PB-03", "attempt": 1, "count": 100, "by": "sentinel" \| "layla", "at"}` |
| `case.verified` | A tick verified pre-cases | `{"incidentId", "count": 57, "at"}` |
| `case.escalated` | A tick escalated pre-cases | `{"incidentId", "count": 3, "reason": "verify_failed", "at"}` |

Discrete events are queued per subscriber (newest 100; older dropped) and are **only** for toasts
and animation. The UI's truth is the latest `snapshot`; a client that ignores the discrete events
still renders correctly.

### 3.8 Snapshot shape

`SentinelSnapshot` = `{revision, now, live, metrics, counters, assumptions, ticker, incidents,
recentPrecases, humanQueue, playbooks, injected}`. Types in §3.9; a full example in §3.10. Size
stays small: ≤ 4 incidents (detail inline, no pre-case lists), ticker 30, recent pre-cases 20,
human queue ≤ 50.

### 3.9 TypeScript types (copy verbatim to `frontend/src/features/sentinel/types.ts`)

```ts
// Mirrors backend/app/sentinel/models.py. JSON is camelCase; times are epoch ms.
import type { Locale, Localized } from "@/data/types";

export type DefectId = "payment" | "esim" | "silent" | "control";
export type RuleId = "INV-01" | "INV-02" | "INV-04" | "INV-05" | "COH-01" | "SIL-01";
export type PlaybookId =
  | "PB-01" | "PB-02" | "PB-03" | "PB-04" | "PB-05"
  | "PB-06" | "PB-07" | "PB-08" | "PB-09";
export type SentinelOwner = "soob" | "aggregator" | "operator" | "unknown";
export type AttributionBasis = "cell" | "cohort" | "line" | "config" | "none";
export type PreCaseStatus =
  | "open" | "remediating" | "verifying" | "resolved" | "escalated" | "false_positive";
export type IncidentStatus = "open" | "mitigating" | "resolved";
export type RemediationState =
  | "idle" | "auto_pending" | "awaiting_approval" | "running" | "done" | "blocked_kill_switch";
export type ApprovalReason = "blast_radius" | "risk_tier";
export type SignalState = "high" | "normal" | "na";
export type TickerMark = "violation" | "fix" | "change" | undefined;

export interface SentinelEventLine {
  eventId: string;
  ts: number;
  type: string; // EventType
  subscriberId?: string; // hashed, 16 hex
  label?: string; // short cohort/route label, e.g. "Pixel 9a · vendor B", never personal data
  mark?: TickerMark;
}

export interface EvidenceItem {
  eventId?: string;
  ts: number;
  claim: Localized;
}

export interface ActionRecord {
  playbookId: PlaybookId;
  attempt: 1 | 2;
  key: string; // `${precaseId}:${playbookId}:${attempt}`
  at: number;
  by: string; // "sentinel" or a person id
  result: "ok" | "failed" | "skipped_kill_switch";
  verifiedAt?: number;
}

export interface PreCaseSummary {
  id: string;
  ruleId: RuleId;
  subscriberId: string;
  msisdnMasked: string;
  severity: 1 | 2 | 3 | 4;
  detectedAt: number;
  latencyMs: number;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  status: PreCaseStatus;
  escalationReason?: "verify_failed" | "kill_switch" | "needs_human";
  incidentId?: string;
}

export interface PreCase extends PreCaseSummary {
  language: Locale;
  aggregatorId: string;
  cohortKey: string;
  firstEventAt: number;
  breachAt: number;
  evidence: EvidenceItem[];
  basis: AttributionBasis;
  confidence: number;
  actions: ActionRecord[];
  notified?: "fixed" | "fixing";
}

export interface Signal {
  state: SignalState;
  /** Observed rate (0..1) for cohort; worst cell/neighbour-median ratio for cell. */
  value?: number;
  /** Baseline rate (cohort) or threshold ratio (cell: 2). */
  baseline?: number;
  n?: number;
  z?: number;
  /** Line: pre-cases whose failure is isolated to the line (cohort and cell normal). */
  isolated?: number;
}

export interface Triangulation {
  cell: Signal;
  cohort: Signal;
  line: Signal;
  apnReject: boolean;
  /** Which row of the decision table fired (DESIGN.md §5.1), 1..6. */
  row: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface CohortRow {
  label: Localized; // e.g. "Pixel 9a · A15-2412 · vendor B"
  n: number;
  affected: number;
  rate: number; // 0..1
  baseline: number; // 0..1
  isIncidentCohort: boolean;
}

export interface LinkedChange {
  changeId: string;
  kind: "deploy" | "config";
  at: number;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  summary: Localized;
  /** first_seen - at, ms; always within 4 h (REL-01). */
  leadMs: number;
}

export interface Remediation {
  playbookIds: PlaybookId[];
  state: RemediationState;
  needsApproval: boolean;
  approvalReasons: ApprovalReason[];
  approval?: { by: string; at: number };
  total: number;
  pending: number; // not yet acted on
  verifying: number; // acted on, waiting for verify (incl. retries)
  retried: number; // pre-cases that needed attempt 2
  verified: number;
  escalated: number;
  creditSar?: number; // per customer, when PB-08 is in the plan
  startedAt?: number;
  finishedAt?: number;
}

export interface NotificationPreview {
  /** Rendered for the incident's first pre-case: masked line, no internal IDs. */
  fixed: Localized;
  fixing: Localized;
  sent: { fixed: number; fixing: number };
  byLanguage: Record<Locale, number>; // affected customers per stored language
  lastSentAt?: number;
}

export interface SentinelIncident {
  id: string;
  signature: string;
  ruleId: RuleId;
  title: Localized;
  summary: Localized;
  cohortKey: string;
  cohort: Record<string, string>;
  status: IncidentStatus;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  basis: AttributionBasis;
  confidence: number;
  firstSeen: number;
  openedAt: number;
  detectionLatencyMs: number;
  count: number;
  blastRadius: number;
  triangulation: Triangulation;
  cohortComparison: CohortRow[];
  linkedChange?: LinkedChange;
  evidence: EvidenceItem[];
  remediation: Remediation;
  notifications: NotificationPreview;
  precaseIds?: string[]; // only from GET /incidents/{id}
}

export interface Playbook {
  id: PlaybookId;
  action: Localized;
  verify: Localized;
  risk: "low" | "medium";
  auto: boolean;
  enabled: boolean; // false = kill switch thrown
  runs: number; // actions executed since reset
}

/** Exactly six, DESIGN.md §7. */
export interface SentinelMetrics {
  contactsDeflected: number;
  detectionP50Ms: number | null; // null until the first pre-case
  autoFixRate: number | null; // 0..1
  falsePositiveRate: number | null; // 0..1
  preventedValueSar: number;
  affectedCustomers: number;
}

export interface SentinelCounters {
  eventsProcessed: number;
  precasesTotal: number;
  precasesOpen: number;
  incidentsOpen: number;
  verified: number;
  escalated: number;
  inboundContacts: number; // contact.inbound from affected customers since first affected
  ticketsOpened: number; // ticket.opened from affected customers since first affected
  notificationsSent: number;
}

export interface SentinelAssumptions {
  costPerContactSar: number; // SENTINEL_COST_PER_CONTACT_SAR, default 25
  deflectionWindowHours: number; // 24
}

export interface SentinelSnapshot {
  revision: number;
  now: number; // server clock; compute "x ago" against this, not the browser clock
  live: {
    subscribers: number; // 12000
    eventsPerSecond: number;
    fastLoopMs: number; // 500
    slowLoopMs: number; // 5000
  };
  metrics: SentinelMetrics;
  counters: SentinelCounters;
  assumptions: SentinelAssumptions;
  ticker: SentinelEventLine[]; // newest first, ≤ 30
  incidents: SentinelIncident[]; // published (count ≥ 5), newest first
  recentPrecases: PreCaseSummary[]; // newest first, ≤ 20
  humanQueue: PreCaseSummary[]; // escalated, ≤ 50
  playbooks: Playbook[];
  injected: Record<DefectId, boolean>;
}

export type SentinelNotice =
  | { type: "precase.opened"; ruleId: RuleId; count: number; incidentId?: string; at: number }
  | {
      type: "incident.opened";
      incidentId: string;
      ruleId: RuleId;
      title: Localized;
      owner: SentinelOwner;
      ownerAggregatorId?: string;
      blastRadius: number;
      at: number;
    }
  | {
      type: "action.executed";
      incidentId?: string;
      playbookId: PlaybookId;
      attempt: 1 | 2;
      count: number;
      by: string;
      at: number;
    }
  | { type: "case.verified"; incidentId?: string; count: number; at: number }
  | {
      type: "case.escalated";
      incidentId?: string;
      count: number;
      reason: "verify_failed" | "kill_switch" | "needs_human";
      at: number;
    };
```

The SSE data of a discrete event does not include `type`; the client adds it from the event name.

### 3.10 Example snapshot (eSIM incident awaiting approval, payment incident already fixed)

`T = 1765274400000` is the moment of the eSIM inject. Times below are relative for readability;
the wire carries absolute ms. Arrays shortened with `…` only where marked.

```json
{
  "revision": 412,
  "now": 1765274401900,
  "live": { "subscribers": 12000, "eventsPerSecond": 21, "fastLoopMs": 500, "slowLoopMs": 5000 },
  "metrics": {
    "contactsDeflected": 37, "detectionP50Ms": 380, "autoFixRate": 1.0,
    "falsePositiveRate": 0.0, "preventedValueSar": 925, "affectedCustomers": 349
  },
  "counters": {
    "eventsProcessed": 11318, "precasesTotal": 349, "precasesOpen": 312, "incidentsOpen": 1,
    "verified": 37, "escalated": 0, "inboundContacts": 0, "ticketsOpened": 0, "notificationsSent": 37
  },
  "assumptions": { "costPerContactSar": 25, "deflectionWindowHours": 24 },
  "ticker": [
    { "eventId": "bg-000913", "ts": 1765274401610, "type": "session.started",
      "subscriberId": "a91c03f2d4b85e11", "label": "Galaxy S25 · RUH-03" },
    { "eventId": "es-0312-f2", "ts": 1765273820000, "type": "esim.download_failed",
      "subscriberId": "0c7d19e2b3a4f580", "label": "Pixel 9a · A15-2412 · vendor B", "mark": "violation" }
  ],
  "incidents": [
    {
      "id": "inc_002",
      "signature": "INV-04|Pixel 9a|A15-2412|vendorB|aggregator:nova",
      "ruleId": "INV-04",
      "title": { "en": "eSIM downloads failing on Pixel 9a (A15-2412) with vendor B profiles",
                 "ar": "فشل تنزيل الشريحة الإلكترونية على ⁦Pixel 9a (A15-2412)⁩ مع ملفات المورّد ⁦B⁩" },
      "summary": { "en": "312 customers got an activation code but their eSIM never downloaded. Only this phone, firmware and profile vendor are affected, starting 5 minutes after Nova Mobile changed its vendor B profile template. Cells and individual lines look normal.",
                   "ar": "312 عميل استلموا رمز التفعيل لكن شريحتهم الإلكترونية ما نزلت. المشكلة محصورة في هذا الجوال وإصدار النظام ومورّد الملفات، وبدأت بعد 5 دقائق من تغيير نوفا موبايل لقالب ملفات المورّد ⁦B⁩. الأبراج والخطوط الفردية سليمة." },
      "cohortKey": "Pixel 9a|A15-2412|vendorB",
      "cohort": { "deviceModel": "Pixel 9a", "firmware": "A15-2412", "esimVendor": "B" },
      "status": "open",
      "owner": "aggregator", "ownerAggregatorId": "nova", "basis": "cohort",
      "confidence": 0.9,
      "firstSeen": 1765267500000, "openedAt": 1765274400380, "detectionLatencyMs": 380,
      "count": 312, "blastRadius": 312,
      "triangulation": {
        "cell": { "state": "normal", "value": 1.3, "baseline": 2.0 },
        "cohort": { "state": "high", "value": 0.18, "baseline": 0.02, "n": 1733, "z": 47.6 },
        "line": { "state": "normal", "isolated": 0, "n": 312 },
        "apnReject": false,
        "row": 2
      },
      "cohortComparison": [
        { "label": { "en": "Pixel 9a · A15-2412 · vendor B", "ar": "⁦Pixel 9a · A15-2412⁩ · المورّد ⁦B⁩" },
          "n": 1733, "affected": 312, "rate": 0.18, "baseline": 0.02, "isIncidentCohort": true },
        { "label": { "en": "Pixel 9a · A15-2412 · vendor A", "ar": "⁦Pixel 9a · A15-2412⁩ · المورّد ⁦A⁩" },
          "n": 400, "affected": 8, "rate": 0.02, "baseline": 0.02, "isIncidentCohort": false },
        { "label": { "en": "Pixel 9a · A15-2398 · vendor B", "ar": "⁦Pixel 9a · A15-2398⁩ · المورّد ⁦B⁩" },
          "n": 350, "affected": 7, "rate": 0.02, "baseline": 0.02, "isIncidentCohort": false },
        { "label": { "en": "Other phones · vendor B", "ar": "جوالات أخرى · المورّد ⁦B⁩" },
          "n": 1100, "affected": 22, "rate": 0.02, "baseline": 0.02, "isIncidentCohort": false },
        { "label": { "en": "Other eSIM activations", "ar": "تفعيلات شرائح إلكترونية أخرى" },
          "n": 600, "affected": 12, "rate": 0.02, "baseline": 0.02, "isIncidentCohort": false }
      ],
      "linkedChange": {
        "changeId": "chg_nova_smdp_77", "kind": "config", "at": 1765267200000,
        "owner": "aggregator", "ownerAggregatorId": "nova",
        "summary": { "en": "Nova Mobile changed the SM-DP+ profile template for vendor B eSIMs",
                     "ar": "غيّرت نوفا موبايل قالب ملفات ⁦SM-DP+⁩ لشرائح المورّد ⁦B⁩" },
        "leadMs": 300000
      },
      "evidence": [
        { "ts": 1765267200000, "eventId": "chg-nova-77",
          "claim": { "en": "Nova changed the vendor B profile template 5 minutes before the first failure", "ar": "غيّرت نوفا قالب ملفات المورّد ⁦B⁩ قبل أول فشل بـ 5 دقائق" } },
        { "ts": 1765274400380,
          "claim": { "en": "18.0% of 1,733 activations in this cohort failed their first download; baseline 2.0% (z = 47.6)", "ar": "فشل التنزيل الأول في 18.0% من 1,733 تفعيل في هذه الفئة، والمعدل المعتاد 2.0% (⁦z = 47.6⁩)" } }
      ],
      "remediation": {
        "playbookIds": ["PB-03"], "state": "awaiting_approval", "needsApproval": true,
        "approvalReasons": ["blast_radius"], "total": 312, "pending": 312, "verifying": 0,
        "retried": 0, "verified": 0, "escalated": 0
      },
      "notifications": {
        "fixed": { "en": "Your eSIM for the line ending ••31 couldn't download. We've sent the profile again and it's now installed on your phone. There's nothing you need to do.",
                   "ar": "شريحتك الإلكترونية للرقم المنتهي بـ ⁦••31⁩ ما كانت تنزل. أرسلنا الملف من جديد وتثبّتت الحين في جوالك. ما يحتاج تسوي أي شي." },
        "fixing": { "en": "We found a problem activating the eSIM for the line ending ••31 and we're fixing it. We expect it to be sorted by 5:00 PM today, and we'll message you as soon as it's done.",
                    "ar": "لقينا مشكلة في تفعيل الشريحة الإلكترونية للرقم المنتهي بـ ⁦••31⁩ ونشتغل على حلها. نتوقع تنحل قبل الساعة 5:00 م اليوم، وبنرسل لك أول ما تخلص." },
        "sent": { "fixed": 0, "fixing": 0 },
        "byLanguage": { "ar": 218, "en": 94 }
      }
    },
    {
      "id": "inc_001",
      "signature": "INV-01|gw-route-B|soob",
      "ruleId": "INV-01",
      "title": { "en": "Payments captured on gateway route B, but no order created",
                 "ar": "مبالغ مخصومة عبر مسار الدفع ⁦B⁩ بدون ما ينشأ الطلب" },
      "summary": { "en": "…", "ar": "…" },
      "cohortKey": "gw-route-B", "cohort": { "paymentRoute": "gw-route-B" },
      "status": "resolved", "owner": "soob", "basis": "cohort", "confidence": 0.9,
      "firstSeen": 1765273200000, "openedAt": 1765273800410, "detectionLatencyMs": 410,
      "count": 37, "blastRadius": 37,
      "triangulation": { "cell": { "state": "na" }, "cohort": { "state": "high", "value": 1.0, "baseline": 0.001, "n": 37, "z": 192.3 },
                         "line": { "state": "normal", "isolated": 0, "n": 37 }, "apnReject": false, "row": 2 },
      "cohortComparison": ["…"],
      "linkedChange": { "changeId": "dep_soob_orders_412", "kind": "deploy", "at": 1765273080000, "owner": "soob",
                        "summary": { "en": "soob-orders deployed version 2026.12.09-1", "ar": "نُشر الإصدار ⁦2026.12.09-1⁩ من ⁦soob-orders⁩" }, "leadMs": 120000 },
      "evidence": ["…"],
      "remediation": { "playbookIds": ["PB-01"], "state": "done", "needsApproval": false, "approvalReasons": [],
                       "total": 37, "pending": 0, "verifying": 0, "retried": 0, "verified": 37, "escalated": 0,
                       "startedAt": 1765273801900, "finishedAt": 1765273804900 },
      "notifications": { "fixed": { "en": "…", "ar": "…" }, "fixing": { "en": "…", "ar": "…" },
                         "sent": { "fixed": 37, "fixing": 0 }, "byLanguage": { "ar": 26, "en": 11 }, "lastSentAt": 1765273804900 }
    }
  ],
  "recentPrecases": ["… 20 PreCaseSummary …"],
  "humanQueue": [],
  "playbooks": [
    { "id": "PB-01", "action": { "en": "Re-trigger order creation", "ar": "إعادة إنشاء الطلب" },
      "verify": { "en": "An order exists", "ar": "الطلب موجود" }, "risk": "low", "auto": true, "enabled": true, "runs": 37 }
  ],
  "injected": { "payment": true, "esim": true, "silent": false, "control": false }
}
```

(The frontend fixture must be fully filled, no `…`.)

---

## 4. Time model

### 4.1 The contradiction and how it is resolved

The spec wants INV-01 (60 s window) *and* "pre-case within 2 s" of injecting. Both hold once we
separate three moments:

- `firstEventAt`: the trigger's own timestamp (payment captured). When the customer was first
  affected. Shown as "affected since".
- `overdueAt = firstEventAt + window`: when the expected follow-up became overdue.
- `breachAt = max(overdueAt, triggerIngestedAt)`: **the first moment Sentinel could know.** Live,
  events arrive within seconds, so `breachAt == overdueAt`. In a replay of history the trigger
  arrives after its window has already passed, so `breachAt` is the ingest time.

**Detection latency = `detectedAt - breachAt`.** That is the headline number ("detected 0.4 s
after it became detectable", target < 2 s). It measures Sentinel, not the replay. We still show
`firstEventAt` beside it, honestly.

Synthetic defects are **back-dated** so every window has already elapsed when they are injected
(payments captured 70 s to 10 min ago; eSIM codes issued 11 min to 1 h 55 min ago; silent lines
silent for 7 days). Nothing is detected inside the inject request itself: the inject only ingests,
and the next fast tick detects. So the latency is real and measured, between 0 and one fast-loop
period plus processing.

### 4.2 Loops

| Loop | Period | Does |
|---|---|---|
| Fast | **500 ms** (`FAST_LOOP_MS`) | release due scheduled events (background feed, verify outcomes) → ingest → *slow pass if due* → due expectations (Loop A) → cohort signals for new violations → attribute → open pre-cases → group → publish incidents at 5 → remediation step → verify step → notify → metrics → one snapshot |
| Slow | **5 s** (`SLOW_LOOP_MS`), **and** on the first fast tick after any inject | recompute cohort stats and cell health, COH-01, SIL-01 scan, REL-01 correlation |

The slow pass runs *inside* a fast tick (before Loop A), so the eSIM cohort signal exists in the
same tick as the INV-04 violations it explains. One asyncio task (`run_sentinel_loop`) calls
`runtime.tick()` via `anyio.to_thread.run_sync`, like `run_ticker`. A failing tick is logged and
the next one runs.

### 4.3 Remediation timing (demo constants, seeded)

| Constant | Value |
|---|---|
| `AUTO_DELAY_MS` (an incident/pre-case waits before auto-fix, so grouping completes and the presenter can narrate) | 1,500 |
| `ACTIONS_PER_TICK` (bulk batch size) | 100 |
| Verify outcome arrives after the action | 600–2,000 ms (seeded per pre-case) |
| `VERIFY_TIMEOUT_MS` (no verify event by then → retry, then escalate) | 3,000 |

So 312 eSIM fixes finish in about 10 s: 4 batches (1.5 s), verifies within 2 s, the 8 retries
wait 3 s and verify or time out 3 s later.

---

## 5. Detection, attribution and grouping

### 5.1 Attribution decision table (Loop C)

Signals per pre-case, computed in the tick that opens it:

- `cellBad`: the pre-case's cell has a session-failure rate ≥ 2× the median of its region's other
  cells, with n ≥ 50 sessions in the last hour (COH-03 check). `na` for rules with no radio part
  (INV-01).
- `cohortBad`: the rule's cohort (§5.3) has violation rate `p ≥ 3 × p0`, `z ≥ 4`, `n ≥ 30`, where
  `p0` is the seeded 7-day baseline and `z = (p - p0) / sqrt(p0 (1 - p0) / n)`. For INV-04 this is
  COH-01 (first-attempt download failure rate since the window start, lookback 2 h).
- `lineBad`: this line/EID has ≥ 2 failures of the same step **and** its cohort and cell are
  normal (the failure is isolated to the line).
- `apnReject`: the line had a `session.rejected` with `payload.cause == "apn"` in the last 10 min.

Rows are checked in order; the first match wins:

| Row | Cell | Cohort | Line | APN reject | Owner | Basis |
|---|---|---|---|---|---|---|
| 1 | high | normal | any | any | `operator` (network) | cell |
| 2 | normal/na | high | any | any | **cohort owner**: the linked change's owner if REL-01 linked one, else the rule's step owner (§5.4); `aggregator` carries `ownerAggregatorId` = the cohort's aggregator | cohort |
| 3 | normal/na | normal | high | any | the rule's step owner (Soob or aggregator provisioning) | line |
| 4 | normal/na | normal | normal | yes | configuration owner: linked config change's owner, else the line's aggregator | config |
| 5 | high | high | any | any | `unknown` (conflicting signals, always a human) | none |
| 6 | otherwise | | | | `unknown` | none |

Rows 1–4 are the spec's table; rows 5–6 make it total. Demo outcomes: payment → row 2 → Soob
(linked deploy owner); eSIM → row 2 → Nova Mobile (linked config owner); silent → row 2 → Rawabi
Connect (no linked change; step owner aggregator, the cohort's aggregator). Rows 1, 3–6 are covered
by unit tests in `test_attribution.py`.

### 5.2 Confidence

`0.60` base; `+0.15` if REL-01 linked a deploy/config change; `+0.15` if the incident's cohort has
≥ 30 affected customers; `−0.20` if the cell is also degraded (rows 1 and 5); clamp to
`[0.30, 0.95]`. Row 6 is fixed at `0.40`. Computed per incident on every slow pass; each pre-case
copies its incident's value once grouped. Demo: payment 0.90, eSIM 0.90, silent 0.75.

REL-01: a `deploy.completed` or `config.changed` whose `scopeDim/scopeValue` matches a dimension
of the incident's cohort and whose time is within the 4 h before `firstSeen`.

### 5.3 Cohort keys, signatures, grouping, idempotency

| Rule | Cohort dimensions | `cohortKey` example |
|---|---|---|
| INV-01 | payment route | `gw-route-B` |
| INV-04 / COH-01 | device model, firmware, eSIM vendor | `Pixel 9a\|A15-2412\|vendorB` |
| SIL-01 | plan family, APN profile | `Data-XL\|apn-v14` |

- **Signature** = `f"{rule_id}|{cohort_key}|{owner_token}"` with `owner_token` = `soob`,
  `operator`, `unknown` or `aggregator:<id>`.
- **Grouping**: every new pre-case joins the incident with its signature (created on first use).
  The incident is **published at `count >= 5`** (`openedAt` = that tick). Fewer than 5: the
  pre-cases stand alone and auto-remediate under their own rules.
- **Idempotency**: (1) a repeated `eventId` is ignored (counted as a duplicate); (2) at most one
  pre-case per `(rule_id, subscriber_id)` while one is non-terminal, and none within the rule's
  window after the last one was detected; (3) action keys `(precase_id, playbook_id, attempt)`:
  executing a key twice is a no-op.

### 5.4 Rule registry

| Rule | Severity | Step owner | Playbooks | Built |
|---|---|---|---|---|
| INV-01 payment captured, no order (60 s) | 3 | soob | PB-01 | P0 |
| INV-04 code issued, eSIM not downloaded (10 min) | 3 | aggregator | PB-03 | P0 |
| SIL-01 paying for data, attached, 0 sessions 7 d (also covers INV-08) | 2 | aggregator | PB-04 + PB-08 | P0 |
| COH-01 cohort eSIM failure ≥ 3× baseline | (signal, not a pre-case) | | | P0 |
| INV-02 order completed, not provisioned (5 min) | 3 | aggregator | PB-05 | P2 |
| INV-05 eSIM installed, line not enabled (2 min) | 3 | aggregator | PB-05 | P2 |

COH-01 does not open its own pre-cases: it is the `cohortBad` signal and evidence for the INV-04
incident it explains. This avoids double-counting the same 312 customers.

---

## 6. Playbooks

| ID | Action | Risk | Auto | Verify with | Simulated outcome |
|---|---|---|---|---|---|
| PB-01 | Re-trigger order creation (replay the payment webhook into soob-orders) | low | yes | `order.created` for the order | per outcome plan |
| PB-02 | Re-apply bundle | low | yes | `session.started` after the action | always ok |
| PB-03 | Re-send the eSIM profile on the last good template | low | yes | `esim.download_completed` | per outcome plan |
| PB-04 | Push APN/carrier settings | low | yes | `session.started` | per outcome plan |
| PB-05 | Enable line/profile | low | yes | `line.enabled` | always ok |
| PB-06 | Retry Nafath callback | low | yes | `identity.callback` with `result=success` | always ok |
| PB-07 | Resubmit port request | medium | no | port status advances | never auto |
| PB-08 | Issue credit (SAR 20, silent cohort) | medium | no | `credit.issued` ledger entry | always ok |
| PB-09 | Notify only | low | yes | `notify.sent` | always ok |

Policy (in `playbooks.py`, each rule has a test):

1. **Auto** only if every playbook in the plan is `low` + `auto`, the incident's blast radius
   is ≤ **200** (a standalone pre-case counts as 1), all kill switches are on, and `AUTO_DELAY_MS`
   has passed since detection. Otherwise `remediation.needsApproval = true` with reasons
   (`blast_radius`, `risk_tier`), state `awaiting_approval`. Auto-actions are Soob's own reversible
   retries through existing integrations; they never relay a diagnosis or case to another company.
2. **Approval** = `POST /incidents/{id}/playbook`. It is the human approval CaseRelay promises.
   It runs the whole plan for every non-terminal pre-case of the incident, `ACTIONS_PER_TICK` per
   tick. Approved actions record `by: <person>`; auto ones `by: "sentinel"`.
3. **At most 2 automatic actions per pre-case**: attempt 1 and one retry. PB-09 (the closing
   message) does not count. A human-triggered `remediate` is not automatic.
4. **Verify**: an action moves the pre-case to `verifying`; the verify event (scheduled by the
   outcome plan) must be observed **after** the action's time. Pass → `resolved`, notify `fixed`.
   No pass within `VERIFY_TIMEOUT_MS` → attempt 2 → no pass → `escalated`
   (`escalationReason: "verify_failed"`), notify `fixing` with ETA. **Never resolved without a
   passed verify.** PB-08 runs once per pre-case alongside PB-04 and is verified by its ledger
   entry; the silent pre-case resolves only when PB-04 verifies (the credit alone doesn't fix
   the data).
5. **Kill switch (T10)**: turning a playbook off takes effect in the same request: queued,
   not-yet-executed actions of that playbook are dropped; their pre-cases go to `escalated` with
   `escalationReason: "kill_switch"` and appear in the human queue. Nothing new auto-runs and
   approval endpoints answer 409 `kill_switch`. Actions already executed still verify (they can't
   be un-sent). Turning it back on resumes nothing by itself. If a playbook is already off when
   an incident's plan is decided, `remediation.state = "blocked_kill_switch"` and its pre-cases go
   straight to the human queue (`kill_switch`).
6. **Contacts deflected** is counted when a pre-case resolves verified and its subscriber has no
   `contact.inbound`/`ticket.opened` since `firstEventAt`.

---

## 7. Metrics

### 7.1 The six fields (`SentinelMetrics`)

| Field | Definition |
|---|---|
| `contactsDeflected` | pre-cases resolved with a passed verify and no inbound contact or ticket from that subscriber since `firstEventAt`. Provisional: the 24 h window (`assumptions.deflectionWindowHours`) is still open in a live demo; the label says so. |
| `detectionP50Ms` | median of `latencyMs` over all pre-cases (null when none) |
| `autoFixRate` | pre-cases resolved verified ÷ pre-cases Sentinel executed a fix on (auto or approved); null when none |
| `falsePositiveRate` | pre-cases rejected by a human ÷ all pre-cases; null when none |
| `preventedValueSar` | `contactsDeflected × costPerContactSar` |
| `affectedCustomers` | distinct subscribers with any pre-case (the spec's missing sixth field) |

`costPerContactSar` = setting `SENTINEL_COST_PER_CONTACT_SAR` (default 25). The UI always shows
"Assumes SAR 25 per avoided contact" next to the SAR value.

### 7.2 After the full demo (exact, from the seed)

| | Payment | eSIM | Silent | Total |
|---|---|---|---|---|
| Affected / pre-cases | 37 | 312 | 412 | **761** |
| Verified | 37 | 309 (304 first try + 5 on retry) | 405 (400 + 5) | **751** |
| Escalated | 0 | 3 | 7 | **10** |
| Contacts, tickets | 0, 0 | 0, 0 | 0, 0 | **0, 0** |

`contactsDeflected = 751`, `preventedValueSar = 18,775`, `autoFixRate = 751/761 = 0.987`,
`falsePositiveRate = 0`, `affectedCustomers = 761`, `detectionP50Ms` measured (≈ 250–500).

### 7.3 Counter tiles (UI)

Six tiles, in this order: **Detection latency** (p50, "from detectable to pre-case"),
**Customers affected**, **Customer contacts** (`inboundContacts`), **Tickets** (`ticketsOpened`),
**Contacts avoided** (`contactsDeflected`, "provisional, 24 h window"), **Value protected**
(`preventedValueSar`, "assumes SAR 25 per contact").

---

## 8. Customer notifications

- Built in `notifications.py` per pre-case at resolve/escalate time, in the subscriber's stored
  language; both languages rendered for the preview.
- Refer to the line as "the line ending ••31" (last two digits from the masked MSISDN, wrapped in
  `⁦…⁩` in Arabic). No order ID, pre-case/incident/playbook ID, hash, vendor, cohort or
  aggregator name. One sentence on what we fixed. Credits show amount and reason.
- `fixing` (unverified) says we are fixing it, with an honest ETA = escalation time + the owner's
  response time (Nova 4 h, Rawabi 6 h, Sahab 8 h, Soob 4 h), formatted in Asia/Riyadh as "by
  2:00 PM today" / "قبل الساعة 2:00 م اليوم" (or "tomorrow"/"بكرة"). Never "resolved".
- Delivery is simulated: a `notify.sent` event per message (counted in `notificationsSent`).

| Template | English | Arabic (Saudi) |
|---|---|---|
| `order_fixed` (PB-01) | Your payment for the line ending ••31 went through, but your order didn't open. We spotted it and fixed it, and your order is now active. There's nothing you need to do. | دفعتك للرقم المنتهي بـ ••31 وصلت، بس طلبك ما انفتح. انتبهنا للمشكلة وصلّحناها، وطلبك الحين مفعّل. ما يحتاج تسوي أي شي. |
| `order_fixing` | Your payment for the line ending ••31 went through, but your order hasn't opened yet. We're fixing it and expect it to be ready by {eta}. You won't be charged twice. | دفعتك للرقم المنتهي بـ ••31 وصلت، بس طلبك للحين ما انفتح. نشتغل على حلها ونتوقع يجهز قبل {eta}، وما راح ينخصم منك مرة ثانية. |
| `esim_fixed` (PB-03) | Your eSIM for the line ending ••31 couldn't download. We've sent the profile again and it's now installed on your phone. There's nothing you need to do. | شريحتك الإلكترونية للرقم المنتهي بـ ••31 ما كانت تنزل. أرسلنا الملف من جديد وتثبّتت الحين في جوالك. ما يحتاج تسوي أي شي. |
| `esim_fixing` | We found a problem activating the eSIM for the line ending ••31 and we're fixing it. We expect it to be sorted by {eta}, and we'll message you as soon as it's done. | لقينا مشكلة في تفعيل الشريحة الإلكترونية للرقم المنتهي بـ ••31 ونشتغل على حلها. نتوقع تنحل قبل {eta}، وبنرسل لك أول ما تخلص. |
| `data_fixed_credit` (PB-04 + PB-08) | Your mobile data on the line ending ••31 wasn't connecting, even though your bundle was active. We've updated your network settings and it's working now. We've also added SAR 20 to your balance for the days you couldn't use it. | الإنترنت على الرقم المنتهي بـ ••31 ما كان يشتغل مع إن باقتك فعّالة. حدّثنا إعدادات الشبكة والحين يشتغل. وأضفنا لك 20 ريال في رصيدك عن الأيام اللي ما قدرت تستخدمه فيها. |
| `data_fixing_credit` | Your mobile data on the line ending ••31 isn't connecting, even though your bundle is active. We're fixing it and expect it to work by {eta}. We've already added SAR 20 to your balance for the days you couldn't use it. | الإنترنت على الرقم المنتهي بـ ••31 ما يشتغل مع إن باقتك فعّالة. نشتغل على حلها ونتوقع يرجع قبل {eta}. وأضفنا لك 20 ريال في رصيدك عن الأيام اللي ما قدرت تستخدمه فيها. |

UI: `NotificationPreview` in the incident detail, modelled on
`features/incidents/UpdatePreview.tsx`: two rows ("When fixed" / "If we can't confirm the fix"),
each with EN and AR `figure`s side by side (current locale first), `lang`/`dir` set per figure,
a chip "Sent to N" (success) or "Preview · sends after verify" (warning), and the per-language
counts.

---

## 9. Integration with the existing CaseRelay flow

The existing engine's `trigger` and `spawn` commands (`app/domain/engine.py`
`trigger_scenario`/`spawn_customers`) create **customer-reported** cases: a new customer, a chat
or voice channel and a customer statement. Using them would put contacts on the board and break
"0 contacts". So:

- **Sentinel has its own state, approval queue and page.** It never calls `DemoStore.execute`, and
  `frontend/src/data/engine.ts` and `backend/app/domain/*` are not touched.
- **Escalations stay in Sentinel.** Escalated pre-cases appear in the Sentinel page's "Needs a
  person" list (`humanQueue`) with their evidence and the honest message already sent. Copy says:
  "These customers haven't contacted us. A reviewer follows up from here." Pushing them into the
  L2 console as a new *proactive* case type is roadmap (needs an engine change).
- **Aggregator relay is not automatic.** The incident shows the owner (e.g. Nova Mobile) and the
  linked change; relaying it to Nova's portal/MCP through the existing bridge is roadmap.
- **Read-only touch points:** the nav item; the PresenterBar link and group; P2: a `SentinelTile`
  on Overview ("Caught before anyone called: N incidents · N customers fixed · 0 contacts"),
  shown only when the backend is configured.
- **Reset is separate.** The PresenterBar's main reset doesn't reset Sentinel; Sentinel has its
  own reset in its presenter group.

---

## 10. UI

### 10.1 Local mode

No `NEXT_PUBLIC_CASERELAY_API_URL`: `SentinelScreen` renders a centred
`StatePanel kind="empty"` titled "Sentinel runs on the CaseRelay server" with body "Start the
backend and set NEXT_PUBLIC_CASERELAY_API_URL to watch live detection." No fake data in the
product view. (The demo runs with the backend.)

### 10.2 Layout (desktop 1440, inside `PageContainer`; Arabic mirrors with logical classes only)

```
┌ PageHeader: "Sentinel"  ·  subtitle  ·  aside: LiveBadge ("Live · 21 events/s") ────────────┐
├ CounterTiles: [Detection 0.4 s][Affected 761][Contacts 0][Tickets 0][Avoided 751][SAR 18,775]┤
├──────────────── grid-cols-[22rem_1fr] gap-4 ──────────────────────────────────────────────────┤
│ EventTicker (h-72, newest on top)   │ IncidentDetail (selected; default newest open)          │
│                                     │  header: title · SentinelOwnerChip · ConfidenceMeter +  │
│ IncidentList                        │          AiTag · CustomerCount(blast radius) · status   │
│  card: title, owner chip,           │          · "detected 0.4 s after it became detectable"  │
│  CustomerCount, status chip,        │          · "affected since 08:05"                        │
│  latency, mini progress bar         │  Triangulation: [Cell normal][Cohort HIGH][Line normal] │
│                                     │          → "Row 2: cohort → Nova Mobile"                │
│ HumanQueue (P1)                     │  LinkedChange card   │ CohortTable (P1)                  │
│  escalated pre-cases, masked line,  │  RemediationPanel: plan PB-03 · "312 is over the 200    │
│  reason, message sent               │    cap, needs your approval" · [Approve and fix 312]    │
│                                     │    progress: ████ 309 verified · 3 escalated            │
│                                     │  NotificationPreview (EN | AR)                          │
│                                     │  EvidenceList (P1)                                      │
├──────────────── grid-cols-2 ──────────────────────────────────────────────────────────────────┤
│ PlaybookTable (kill switches)       │ Guardrails                                              │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

Empty state (no incidents): the detail column shows a calm panel: "All clear. 12,000 subscribers
watched, 0 pre-cases." with the ticker still running. This is the demo's opening frame.

Reuse: `PageContainer`/`PageHeader`, `Chip`, `Button` (`primary` for approve), `Switch`,
`StatePanel`, `Skeleton`, `OwnerChip`, `ConfidenceMeter`, `AiTag` (attribution is machine output),
`CustomerCount`, `HumanStamp` (approver), `@/lib/format`. Tokens: `bg-surface`, `shadow-e1`,
`rounded-lg`, `border-line`, `text-fg-muted`; Soob = accent, aggregator = agg, operator = neutral,
unknown = warning; progress verified = success, escalated = warning, pending = sunk. Numbers use
`tabular`. Motion: only `animate-tick` on counter change and `animate-enter` on a new incident;
respect `prefers-reduced-motion`. Calm: no red banners for incidents Sentinel already handles.

Accessibility: the approve button names the count ("Approve and fix 312 customers"); tiles are a
`<dl>`; incident cards are buttons with `aria-pressed`; the ticker is `role="log"` with
`aria-live="off"`; a polite live region announces only incident openings and remediation
completion.

### 10.3 Status and labels

| Value | EN | AR |
|---|---|---|
| owner `operator` | Operator network | شبكة المشغّل |
| incident `open` | Open | مفتوحة |
| incident `mitigating` | Fixing | قيد الإصلاح |
| incident `resolved` | Fixed | تم الإصلاح |
| remediation `auto_pending` | Fixing automatically | يُصلَح تلقائيًا |
| remediation `awaiting_approval` | Needs your approval | بانتظار موافقتك |
| remediation `blocked_kill_switch` | Paused by kill switch | موقوف بمفتاح الإيقاف |
| pre-case (term) | Pre-case | حالة استباقية |
| blast radius | Customers affected | العملاء المتأثرون |
| contacts avoided | Contacts avoided | تواصل تم تفاديه |
| kill switch | Kill switch | مفتاح الإيقاف |

### 10.4 Messages

`messages/{en,ar}/sentinel.json` top-level groups: `title`, `subtitle`, `local.*`, `live.*`,
`tiles.*` (label + hint for each of six), `ticker.*`, `incidents.*`, `detail.*`, `triangulation.*`
(`cell`, `cohort`, `line`, `row.1..6`, `state.high|normal|na`, value templates such as
`"{rate} vs {baseline} baseline (n = {n})"`), `change.*`, `cohortTable.*`, `remediation.*`
(`approve: "Approve and fix {count}"` with plural forms, `reason.blast_radius: "{count} customers is over the 200 cap"`,
`reason.risk_tier`, progress labels), `notifications.*`, `human.*`, `playbooks.*`, `guardrails.*`
(the §11 lines), `status.*`, `owner.operator`, `rule.<id>`, `toast.*`. Arabic is Saudi, full RTL,
with plural forms like the existing files; `messages.test.ts` checks the keys match.
`presenter.json`: `go.sentinel`, `sentinel.label`, `sentinel.inject.payment|esim|silent|control`,
`sentinel.reset`, `sentinel.resetConfirm`, `sentinel.toast.*`.

### 10.5 Presenter controls

Hidden like the rest of the PresenterBar (Shift+D). On the Sentinel route the bar shows:
`[1 Payment] [2 eSIM] [3 Silent] [Control]` (each disabled once `injected[defect]`), and
`[Reset Sentinel]` (two-step arm like the main reset). Buttons call the demo endpoints and toast on
success.

---

## 11. Guardrails (backend enforces, UI states them)

Enforced (each has a test in `test_models.py` or `tests/routes/test_sentinel.py`):

- Ingest refuses (422) `payload` keys named `msisdn`, `phone`, `name`, `email`, `text`, `body`,
  `message`, `content`, `lat`, `lon`, `location`; `subscriberId`/`eid` that are not 16 lowercase
  hex; `msisdnMasked` that contains 4+ consecutive digits; payloads over 16 keys.
- Hashed subscriber IDs only; raw MSISDNs are never stored (the generator hashes and masks, then
  drops the raw number).
- Cohort statistics need n ≥ 30.
- Cell IDs only, never coordinates.
- Auto-actions only for low-risk reversible playbooks under the 200 cap; everything else waits for
  a person.

Stated in the Guardrails panel (copy, EN/AR): metadata and service events only (no content,
browsing or message bodies); hashed IDs in detection, unmasking only inside an approved case;
cohort minimum 30; cell-level location only; reversible auto-actions only; blast-radius cap 200;
retention 30 days raw events / 180 days case evidence (policy; not enforced in the demo); aligned
with SAMA/CST expectations and SDAIA PDPL, pilot path the CST sandbox.

---

## 12. Determinism: the seeded world

`SEED = 20261209`; `random.Random(SEED)` for the population, `Random(SEED + n)` for the n-th
background tick. **Planted counts are placed exactly, not sampled**; randomness only picks
attributes and timestamps. All inject timestamps are relative to the inject time `T` (server
clock), so tests with a fake clock get identical results.

### 12.1 Population (on reset)

12,000 subscribers with a healthy 7-day summary (`bundle_active`, `charged_at` in the last 30 d,
`attach_days_7d` 5–7, `sessions_7d` 20–300, `last_session_at` < 24 h ago). The population is "the
subscribers with a journey in the replay window" (a launch-week promotion explains the many Pixel
9a eSIM activations).

| Dimension | Values |
|---|---|
| Aggregator | nova 5,000 · rawabi 4,000 · sahab 3,000 |
| Device model (6) | Pixel 9a, iPhone 16, iPhone 15, Galaxy S25, Galaxy A56, Redmi Note 14 |
| Plan family (3) | Data-S, Data-XL, Unlimited |
| Region (4) / cells (20) | Riyadh RUH-01..05, Jeddah JED-01..05, Dammam DMM-01..05, Madinah MED-01..05 |
| Language | 70% ar, 30% en |
| Cell health | every cell 0.8–1.4% session failures, n 400–900/h; worst ratio to neighbour median ≤ 1.3 |
| Baselines `p0` | eSIM first-attempt failure 0.02 for every cohort; payment route no-order 0.001; silent share 0.005 |

### 12.2 Defects and control

**`payment`** (inject at `T`): `deploy.completed` `dep_soob_orders_412` at `T − 12 min`
(owner soob, scope `paymentRoute = gw-route-B`). 37 `payment.captured` on `gw-route-B` at
`T − 10 min … T − 70 s`, amounts SAR 85/115/150, no `order.created`. Control in the same inject:
68 captures on `gw-route-A` and 52 on `gw-route-C`, each with `order.created` 1–5 s later.
Expected: 37 INV-01 pre-cases (severity 3), 1 incident `INV-01|gw-route-B|soob`, confidence 0.9,
auto PB-01 after 1.5 s, 37 verified.

**`esim`** (inject at `T`): `config.changed` `chg_nova_smdp_77` at `T − 2 h` (owner nova, scope
`esimVendor = B`, component "Nova SM-DP+ profile template, vendor B").

| Cohort (all nova unless stated) | n | First-attempt failures | Outcome |
|---|---|---|---|
| Pixel 9a · A15-2412 · vendor B (defect) | 1,733 | 312 (18.0%) | the 312 fail 1–3 times, never complete |
| Pixel 9a · A15-2412 · vendor A | 400 | 8 (2.0%) | recover on retry within 3–8 min |
| Pixel 9a · A15-2398 · vendor B | 350 | 7 (2.0%) | recover within 3–8 min |
| Other models · vendor B | 1,100 | 22 (2.0%) | recover within 3–8 min |
| Other eSIM activations (rawabi/sahab) | 600 | 12 (2.0%) | recover within 3–8 min |

Codes issued at `T − 1 h 55 min … T − 11 min`; every completion followed by `line.enabled` within
30–90 s. Expected: COH-01 high for the defect cohort only (z ≈ 47.6), 312 INV-04 pre-cases, 0
from controls, 1 incident `INV-04|Pixel 9a|A15-2412|vendorB|aggregator:nova`, blast radius 312,
linked change lead 5 min, confidence 0.9, needs approval (312 > 200). Outcome plan for PB-03: the
first 304 (sorted by subscriber id after a seeded shuffle) verify on attempt 1, 5 on attempt 2,
3 never (escalated).

**`silent`** (inject at `T`): for the 1,600 rawabi `Data-XL` subscribers, one `usage.rollup`
(7-day window ending `T`) plus `charge.applied` in the last 7 days. 430 on `apn-v14`: 412 with
`sessions7d = 0`, `attachDays7d ≥ 1`; 18 with sessions. 1,170 on `apn-v13`, all with sessions.
Expected: 412 SIL-01 pre-cases (`firstEventAt = T − 7 d`), 0 among the 1,188 others, 1 incident
`SIL-01|Data-XL|apn-v14|aggregator:rawabi`, no linked change, confidence 0.75, needs approval
(412 > 200 and PB-08 is medium). Outcome plan for PB-04: 400 attempt 1, 5 attempt 2, 7 never;
PB-08 credit SAR 20 for all 412.

**`control`** (inject at `T`): 500 Galaxy S25 · vendor A eSIM activations (10 transient failures
that recover) and 200 payments on routes A/C with orders. Expected: **0 pre-cases.**

**Background feed** (always, from reset): ~20 healthy events/s drawn from the non-planted
subscribers: payment → order 1–5 s later, code → download 40–180 s later → line enabled, sessions.
Never touches `gw-route-B`, the defect eSIM cohort, or `apn-v14`. Expected: 0 pre-cases forever.

---

## 13. Acceptance tests (spec §10 → files)

| ID | Test (file :: name) | Pass condition |
|---|---|---|
| T1 | `tests/sentinel/test_engine.py::test_t1_payment_without_order_opens_inv01_precase_within_2s` (+ `test_invariants.py` unit) | inject `payment` at T, `tick(T + 500)`: 37 pre-cases, rule INV-01, severity 3, every `latencyMs ≤ 2000` |
| T2 | `test_engine.py::test_t2_replayed_events_open_no_duplicate_precase`; `tests/routes/test_sentinel.py::test_ingest_counts_duplicates` | same batch ingested twice → `duplicates == n`, pre-case count unchanged; a second capture for the same subscriber inside the window → no new pre-case |
| T3 | `test_engine.py::test_t3_esim_cohort_defect_opens_one_aggregator_incident` | exactly 1 incident, blast radius 312 (≥ 300), owner aggregator `nova`, basis cohort, linked change `chg_nova_smdp_77` |
| T4 | `test_engine.py::test_t4_bulk_remediation_needs_approval_then_all_verified_or_escalated`; `tests/routes/test_sentinel.py::test_remediating_a_capped_precase_needs_approval` | before approval no actions and `needsApproval`; after approval + ticks: 309 resolved, 3 escalated, 0 in between |
| T5 | `test_playbooks.py::test_t5_failed_verify_retries_once_then_escalates_never_resolved` | attempt 1 + attempt 2 then `escalated`, `verify_failed`; status was never `resolved`; notified `fixing` |
| T6 | `test_engine.py::test_t6_healthy_control_and_background_open_no_precases` | inject `control` + 10 simulated minutes of background ticks → 0 pre-cases, 0 incidents |
| T7 | `test_engine.py::test_t7_silent_scan_finds_412_and_no_control_lines` | 412 SIL-01 pre-cases, none on the 18 + 1,170 others |
| T8 | `test_metrics.py::test_t8_metrics_has_six_fields_consistent_with_store`; `tests/routes/test_sentinel.py::test_metrics_endpoint` | exactly the six keys; values recomputed from the pre-cases match; after the full script 751 / 18,775 / 761 |
| T9 | `test_notifications.py::test_t9_arabic_notification_is_rtl_masked_without_internal_ids`; frontend `NotificationPreview.test.tsx` | Arabic text's first strong character is Arabic; contains `••31`; no `pc_`, `inc_`, `PB-`, subscriber hash, order id, vendor or aggregator name; figure has `dir="rtl"` `lang="ar"` |
| T10 | `test_playbooks.py::test_t10_kill_switch_stops_queued_auto_actions_immediately`; `tests/routes/test_sentinel.py::test_kill_switch_blocks_approval` | PB-01 off before the payment auto-fix → 0 PB-01 actions after the switch, 37 escalated `kill_switch`; approve with PB-03 off → 409 `kill_switch` |

Frontend tests worth having beyond one-per-file: `SentinelScreen.test.tsx` (local-mode panel;
empty "All clear" state; renders incidents from the fixture), `RemediationPanel.test.tsx` (approve
button calls the API once and disables while busy; shows reasons), `PlaybookTable.test.tsx`
(switch calls `setPlaybook`), `useSentinel.test.ts` (with `FakeEventSource`: snapshot replaces
state; reconnect on error; notices don't change state), `PresenterBar.test.tsx` (Sentinel group
only on the Sentinel route).

---

## 14. Demo script (≈ 70 s, on `/ar/sentinel` or `/en/sentinel`, backend running)

Before: `POST /api/sentinel/demo/reset` (Presenter: Reset Sentinel). Open the page; Shift+D.

| t | Action | On screen | Say |
|---|---|---|---|
| 0:00 | none | Ticker running ~20 events/s; tiles all 0; "All clear. 12,000 subscribers watched, 0 pre-cases." | "This is every payment, order, eSIM and data session on Soob, live. Nothing is wrong, so Sentinel shows nothing." |
| 0:08 | **1 Payment** | < 1 s: incident "Payments captured on gateway route B, no order", Soob, 37 customers, "detected 0.4 s after it became detectable", linked deploy soob-orders 12 min earlier. ~2 s later "Fixing automatically", then 37 verified, 37 messages sent. | "37 people paid and got no order. Sentinel grouped them into one incident, traced it to our own deploy, replayed the orders and checked each one before telling the customer. No one called." |
| 0:22 | **2 eSIM** | Incident Nova Mobile, 312 customers. Triangulation: Cell normal · Cohort 18% vs 2% · Line normal → Row 2 → Nova. Linked config change 5 min before the first failure. "312 is over the 200 cap, needs your approval." | "Same symptom could be the network, the phone, or the line. The table says cohort: only Pixel 9a on this firmware with vendor B profiles, right after Nova's config change." |
| 0:38 | **Approve and fix 312** | Progress bar fills: 309 verified, 3 to a person; AR/EN messages preview, sent counts. | "Big actions wait for a human. One click, 312 profiles re-sent, each verified. Three didn't verify, so they go to a person with an honest ETA. We never say fixed until it is." |
| 0:50 | point at tiles | Affected 349 · Contacts 0 · Tickets 0 | "349 customers affected. Zero contacts. Zero tickets." |
| 0:54 | **3 Silent** | Incident Rawabi Connect, 412: paying for data, attached, zero sessions for 7 days. Needs approval (over cap, credit is medium risk). | "And the ones who never call: 412 people paying for data they can't use." |
| 1:00 | **Approve and fix 412** | Settings pushed + SAR 20 credit; 405 verified, 7 to a person; 412 messages. | "One approved action: settings pushed, credit issued, everyone told in their language." |
| 1:08 | point at tiles and Guardrails | Contacts avoided 751 · SAR 18,775 "assumes SAR 25 per contact" | "751 contacts that never had to happen. The SAR figure is an assumption and it's labelled. Metadata only, hashed IDs, reversible auto-actions, human approval above 200." |

Fallback: if a number looks off, Reset Sentinel and re-inject (each inject is exact and
idempotent per reset).

---

## 15. Spec deviations

| # | Spec | This design | Why |
|---|---|---|---|
| 1 | Paths `/events/ingest`, `/sentinel/*`, `/incidents`, `/metrics` | Everything under `/api/sentinel/*`; ingest is `POST /api/sentinel/events` | Repo convention (`/api` prefix); avoids clashing with CaseRelay's own incidents |
| 2 | snake_case JSON, ISO timestamps | camelCase via `CamelModel`, epoch ms | Repo convention, matches the front end |
| 3 | `latency_ms = detected_at − first_event_at` | `latencyMs = detectedAt − breachAt`, `breachAt = max(firstEventAt + window, ingestedAt)`; `firstEventAt` kept and shown | Resolves 60 s window vs "within 2 s"; measures Sentinel, not the replay (§4.1) |
| 4 | Fast loop 2 s, slow loop 30 s | 500 ms and 5 s, slow pass also right after an inject | Latency target < 2 s and a snappy demo |
| 5 | Payments "in the last 10 minutes" detected "within 2 s" | Back-dated 70 s–10 min, detected on the first tick after ingest | Same as 3 |
| 6 | Event fields | Added `aggregatorId`, `paymentRoute`, `apnProfile`; event types `line.attached`, `usage.rollup`, `credit.issued`, `contact.inbound`, `ticket.opened` | Cohort keys for payments and silent failure; a 7-day usage summary instead of millions of session events; counting contacts and tickets honestly |
| 7 | Masked MSISDN `+9665****1234` | Repo format `+966 5• ••• ••31` (`app.privacy.mask_phone`); customers see "line ending ••31" | One masking rule across CaseRelay; shows less |
| 8 | Attribution `operator\|aggregator\|soob\|unknown` from a 4-row table | Same owners + `basis`; 6 ordered rows (adds conflict and no-signal rows); "configuration owner" and "aggregator/vendor/device" resolve to a concrete owner via the linked change or the step owner | The table must be total and the UI needs one owner |
| 9 | `line_bad = eid_failures ≥ 2` | Also requires cohort and cell normal | "Line" means isolated to the line; otherwise row 3 fires on every cohort defect |
| 10 | COH-01 opens pre-cases | COH-01 is the cohort signal/evidence for INV-04's incident | Avoids double-counting the same 312 customers |
| 11 | INV-08 and SIL-01 listed separately | One rule, SIL-01 | Same condition |
| 12 | Six metrics, five listed | Sixth = `affectedCustomers`; live counters (contacts, tickets, ...) are separate | Fix the spec gap; T8 checks exactly six |
| 13 | `contacts_deflected` = no contact in 24 h | Counted at verify time as provisional (no contact since first affected); label says the 24 h window is still open | A live demo can't wait 24 h |
| 14 | Confidence "+0.15 if cohort is large" | Large = ≥ 30 affected | Spec doesn't define large |
| 15 | Blast-radius cap applies to "bulk remediation" | Cap applies to auto-runs of any incident > 200; approval is the human click; auto also requires low risk and no kill switch | CaseRelay's principle: big or risky actions need a human |
| 16 | Max 2 auto actions | PB-09 notify not counted; human-triggered actions not counted | Notify is communication, not a change |
| 17 | Spec §9 step 6 "credit issued" automatically | PB-08 (medium) runs only inside the approved bulk action | Spec's own table says PB-08 is not auto |
| 18 | Incident statuses open/mitigating/resolved | Kept; approval lives in `remediation.state`; an incident with escalations stays `mitigating` | Never claim resolved while people are still affected |
| 19 | Remediate/verify endpoints act per pre-case | Also `POST /incidents/{id}/playbook` as the approval; demo endpoints `inject`/`reset` | Demo needs controls; one approval per incident |
| 20 | "312 activation codes reissued" | PB-03 re-sends the profile on the last good template (pre-change) | Reissuing on the broken template wouldn't verify |
| 21 | Indonesian/Urdu demo extras | Not built | Time |
| 22 | SQLite "if time" | Memory only, reset on restart | Time; demo resets anyway |
| 23 | Healthy control "cohort" | Background feed + controls inside each inject + a `control` inject | Proves no noise continuously, not just once |
| 24 | Spec's 12,000 subscribers vs 312 at 18% | Population = subscribers with a journey in the window; launch promo explains 1,733 Pixel 9a activations | Keeps both numbers |

---

## 16. Not built (cut scope)

- Rules INV-03, INV-06, INV-07, INV-09, INV-10; COH-02, COH-03 as a pre-case source (its cell check
  is used by attribution), COH-04, REG-01 fix warranty; all of Loop E. INV-02/INV-05 are P2.
- An operator/cell-outage inject (row 1 is unit-tested only).
- Ingest authentication, rate limits, persistence (`STATE_FILE`), retention jobs.
- Relaying a Sentinel incident to the aggregator portal or MCP; turning escalations into L2
  console cases; customer-side tracker for proactive messages; unmasking flow.
- A Sentinel engine in the browser (local mode shows a notice).
- Pre-case drill-down page and per-pre-case remediate/verify/reject buttons in the UI (the API
  exists, P1); nav badge; Overview tile is P2.
- Real message delivery (simulated `notify.sent`); Indonesian/Urdu.
- ML, DPI, content analysis, real operator integrations.

---

## 17. Build order and hand-off

**Backend** (target: P0 API up by ~07:00, demo path green by ~09:00):
1. `models.py` + `generator.py` (population + payment) + `journeys.py` + `invariants.py` (INV-01)
   + `engine.py` tick + `runtime.py` + routes `state`/`stream`/`demo/*`. Push.
2. `attribution.py`, `incidents.py`, `cohorts.py` (REL-01, COH-01, cell), eSIM inject.
3. `playbooks.py` (auto + approval + verify + retry + escalate + kill switch), `notifications.py`,
   `metrics.py`; silent inject + SIL-01; background feed; `control`.
4. P1 endpoints (ingest, precases, incidents, playbooks list, reject/remediate/verify).

**Frontend** (build against `src/test/sentinelFixture.ts` until the backend is up):
1. Route, nav, messages skeleton, types, `sentinelApi.ts`, `useSentinel.ts`, `SentinelScreen`
   local/empty/loading states, `CounterTiles`, `EventTicker`, `LiveBadge`.
2. `IncidentList`, `IncidentDetail`, `Triangulation`, `LinkedChange`, `RemediationPanel`,
   `NotificationPreview`, `SentinelOwnerChip`.
3. `PlaybookTable`, `Guardrails`, `SentinelPresenterGroup` + PresenterBar wiring; Arabic pass at
   1440 RTL.
4. P1 `CohortTable`, `EvidenceList`, `HumanQueue`; P2 Overview tile, toasts from notices.

Run locally with the ports the orchestrator assigns (never 3100 or 8000): backend
`FRONTEND_ORIGIN=http://localhost:<fe-port> uv run uvicorn app.main:app --port <be-port>`;
frontend `NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:<be-port> npm run dev -- -p <fe-port>`.
