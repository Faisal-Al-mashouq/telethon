# CaseRelay UI: build plan

> **Historical.** This is the plan the front end was built from. Where the build changed course
> (an icon rail instead of a top bar, the presenter panel hidden until Shift+D, Nova's portal at
> `/{l}/nova`, the Overview and Agents pages, a FastAPI backend), `DESIGN-DECISIONS.md` records why,
> and `REPORT.md` describes what exists now.

Front end only, in `frontend/`. Mock data in typed fixtures, all state in one client-side demo
store so the whole Scenario 5 story runs without a reload. Product truth lives in `PRODUCT.md`;
choices and their reasons live in `DESIGN-DECISIONS.md`.

## 1. Routes and screens

Every route lives under a locale segment, `/{en|ar}/…`. The segment sets `<html lang dir>` on the
server, so Arabic renders right-to-left on the first paint with no flash.

| Route | Screen | Audience | Viewport |
|---|---|---|---|
| `/` | Redirects to `/en/console` | | |
| `/{l}/console` | **L2 review console (hero).** `?case=<id>` selects a case | Soob engineer | 1440 |
| `/{l}/incidents/[id]` | Incident view | Soob engineer | 1440 |
| `/{l}/aggregator` | Aggregator portal: case list | Aggregator team | 1440 |
| `/{l}/aggregator/cases/[id]` | Aggregator case detail + "Post fix" | Aggregator team | 1440 |
| `/{l}/aggregator/mcp` | MCP connection + live agent activity | Aggregator team | 1440 |
| `/{l}/chat` | Customer chat (+ "Call instead" voice view in the same route) | Customer | 390 |
| `/{l}/scorecard` | Scorecard | Support lead | 1440 |

The **presenter bar** sits at the top of every route (demo only) and can be collapsed.

Any screen can be forced into a state with `?state=empty|loading|error`, which the presenter bar
also exposes, so all four states can be shown and screenshotted. Low confidence is real data:
Scenario 3's case comes back from L1 as owner *unknown* at 31%, and Scenario 6 at 58%.

## 2. Component inventory

**Shell and primitives** (`src/components/ui/`, `src/components/shell/`)
- `AppShell` (staff): narrow ink rail with nav (Console, Incidents, Aggregator, Scorecard, Chat)
- `PresenterBar`: elapsed timer, scenario triggers 1–6, "Spawn 20 customers", screen-state
  switch, reset, collapse
- `LocaleToggle`: EN ⇄ عربي, keeps the current path and query
- `Button`, `Chip`, `Kbd`, `Skeleton`, `Textarea`, `Select`, `Tooltip`-free `Meter`
- `StatePanel`: shared empty / error block (icon, title, body, action)
- `AiTag`: "AI" marker + confidence; `HumanStamp`: who + when
- `OwnerChip`: Soob / aggregator name / unknown
- `ConfidenceBar`: value + band (high ≥ 80, medium 60–79, low < 60) + label
- `SlaTimer`: countdown with risk tone; stops and shows "Stopped at 2h 14m" when fixed
- `RelayTrack`: the signature, a four-station track (L0 → L1 → L2 → Owner) showing where a case is
- `MaskedText`: masks PII with a reveal control that logs who revealed it

**L2 console** (`src/components/console/`)
- `CaseQueue`, `QueueItem` (risk-sorted, incident badge with customer count, keyboard nav)
- `CaseHeader`, `CustomerSummary` (masked)
- `VerdictCard` (owner chip, confidence bar, description, AI tag)
- `InvestigatingPanel` (live L1 steps)
- `EvidencePanel` → `TraceWaterfall` (failing span highlighted), `LogLines`, `MetricSparkline`,
  `LogfireLink`
- `ActionPanel` → Approve (primary), `EditVerdictForm` (owner + description inline),
  `RejectForm` (reason), `ReassignForm`; `ActivityLog` (human actions)

**Incident** (`src/components/incident/`): `RootCauseHeader`, `AffectedCustomers`,
`IncidentTimeline`, `AggregatorCaseStatus`, `CustomerUpdatePreview` (EN + AR side by side)

**Aggregator** (`src/components/aggregator/`): `AggregatorCaseList`, `EvidencePack`,
`StatusThread`, `PostFixForm`, `McpConnection`, `McpActivityLog`

**Customer** (`src/components/chat/`): `ChatThread`, `MessageBubble`, `OtpStep` (phone → code),
`OrderPicker` (plain-language cards), `StatusTracker`, `CallView` (transcript + speaking
indicator), `Composer`

**Scorecard** (`src/components/scorecard/`): `AggregatorScoreTable`, `OverallMetrics`

## 3. Mock data model (`src/data/`)

```ts
type Locale = "en" | "ar";
type Localized = Record<Locale, string>;
type OwnerKind = "soob" | "aggregator" | "unknown";

Aggregator  { id, name: Localized, slaHours, contactTeam }                       // 3 aggregators
Customer    { id, name: Localized, phone, language: Locale, city: Localized }
Order       { id, customerId, aggregatorId, product: Localized, plainLabel: Localized, purchasedAt }
Scenario    { id: 1..6, title: Localized, faultOwner: OwnerKind, aggregatorId?, rootCause: Localized,
              investigation: InvestigationStep[], verdict: Verdict, customerUpdate: Localized }
Verdict     { owner: OwnerKind, aggregatorId?, confidence: number /*0..1*/, summary: Localized,
              evidence: Evidence }
Evidence    { trace?: Trace, logs?: LogLine[], metric?: MetricSeries, logfireUrl? }
Case        { id, scenarioId, customerId, orderId, channel: "chat"|"voice", openedAt, slaDueAt,
              stage: "investigating"|"review"|"approved"|"with_owner"|"fixed"|"rejected",
              verdict?: Verdict, verdictEdited?: boolean, incidentId?, actions: HumanAction[] }
Incident    { id, scenarioId, caseIds, rootCause: Localized, timeline: TimelineEvent[],
              aggregatorCaseId? }
AggregatorCase { id, aggregatorId, incidentId?|caseId?, status: "new"|"acknowledged"|"fixing"|"fixed",
              sentAt, slaDueAt, stoppedAt?, thread: ThreadMessage[] }
McpActivity { id, at, actor: "agent"|"caserelay", action, caseId }
```

Fixtures: six scenarios, 3 aggregators (placeholder names: Nova Mobile, Rawabi Connect, Sahab
Telecom), ~14 baseline customers with Arabic and English names, plus a generator for the
"Spawn 20 customers" incident. Times are stored as minute offsets from the demo start so countdowns
always look live. Every fixture is typed, and screens read them only through the store and
`src/data/api.ts` (`getCases`, `getIncident`, …), the seam where a real backend plugs in.

## 4. i18n and RTL

- Route-level locale (`/en`, `/ar`), `<html lang dir>` rendered on the server.
- Typed dictionaries `src/i18n/en.ts` and `src/i18n/ar.ts`; `ar` must satisfy the `en` shape, so
  a missing key is a type error. `useT()` returns `t(key, vars)`.
- Mock content is `Localized`, read with `pick(text, locale)`.
- Layout uses only logical properties: `ms-/me-/ps-/pe-/start-/end-/text-start`, `border-s/e`.
  A lint rule (`no-restricted-syntax` on `ml-|mr-|pl-|pr-|left-|right-|text-left|text-right`)
  fails the build on physical classes.
- Direction-bearing icons (arrows, chevrons) flip with `rtl:-scale-x-100`.
- Digits: Western (Latin) digits in both locales for times, counts and IDs
  (`ar-SA-u-nu-latn`), the common choice in Saudi product UI and steadier in tabular data.
- Code, log lines, trace spans and IDs are always `dir="ltr"` islands inside Arabic layouts.

## 5. Design tokens (CSS variables in `globals.css`, Tailwind v4 `@theme`)

Scene: a Soob support engineer at a desk in a Riyadh office, daylight plus overhead light, long
shifts on a large monitor. That makes a **light** working surface, with a dark ink rail for the
shell. Colour strategy: **Restrained** (tinted neutrals + one accent) with a full semantic layer.

| Token | Value (OKLCH) | Use |
|---|---|---|
| `--ink` | 0.23 0.03 252 | shell rail, primary text |
| `--canvas` | 0.975 0.004 250 | page ground |
| `--surface` | 1 0 0 | panels |
| `--surface-sunk` | 0.962 0.005 250 | wells, evidence background |
| `--line` / `--line-strong` | 0.915 0.006 250 / 0.86 0.008 250 | borders |
| `--fg` / `--fg-muted` / `--fg-subtle` | 0.24 0.02 255 / 0.45 0.02 255 / 0.53 0.017 255 | text, all ≥ 4.5:1 on surface |
| `--accent` | 0.48 0.09 200 (deep teal) | primary action, selection, Soob owner |
| `--agg` | 0.48 0.14 285 (indigo-violet) | aggregator owner |
| `--danger` / `--warning` / `--success` | 0.53 0.19 25 / 0.52 0.12 65 / 0.5 0.12 155 | SLA risk, errors, fixed |

Type: IBM Plex Sans + IBM Plex Sans Arabic (one family voice), IBM Plex Mono for logs, traces and
IDs only. Fixed rem scale, ratio ≈ 1.15: 12 / 13 / 14 (body) / 16 / 18 / 21 / 26. Arabic gets line
height 1.7 (Latin 1.5) and never uses letter-spacing or uppercase.

Spacing: 4 px base (4, 8, 12, 16, 20, 24, 32, 48). Radius: 6 controls, 8 panels, 14 chat bubbles
and phone sheets, full for chips. Elevation: borders first; `e1` for raised cards, `e2` for
popovers and the presenter bar.

## 6. Build order

1. Foundation: scaffold, tokens, fonts, i18n, store, fixtures, shell, presenter bar (minimal)
2. L2 console (hero), including the live "L1 investigating" state
3. Incident view
4. Aggregator portal (list, detail, MCP)
5. Customer chat + voice
6. Scorecard
7. Presenter bar, finished

After each screen: `npm run typecheck`, `npm run lint`, `npm test -- <component tests>`,
Playwright screenshots (1440 EN/AR; chat at 390 EN/AR), look at them, commit.

## 7. Definition of done (per screen)

Common to all screens:
- [ ] EN and AR render, and AR is mirrored (nav, columns, icons, alignment), not just translated
- [ ] Language toggle visible and keeps the route
- [ ] Empty, loading, error and low-confidence/unknown states exist and are reachable
- [ ] Only mock fixtures through the store/api seam; no inline magic data in components
- [ ] AI output shows the AI tag and confidence; human actions show who and when
- [ ] Contrast AA; visible focus rings; no physical left/right classes
- [ ] Typecheck, lint and component tests pass; screenshots reviewed

Screen specific:
- **Console:** queue sorted by SLA risk with incident badges; masked customer; verdict card;
  trace with the failing span highlighted, logs, sparkline, Logfire links; approve / edit /
  reject-with-reason / reassign all work; live investigating steps; full keyboard operation
  (j/k or ↑/↓ for the queue, `a` approve, `e` edit, `r` reject, `g` reassign); approval is the
  only way a case leaves Soob.
- **Incident:** root cause on top; affected customers; timeline with all five events; aggregator
  status + timer; bilingual update preview before sending.
- **Aggregator portal:** countdowns; evidence pack limited to the case's fields; status thread;
  post-fix stops the timer; MCP endpoint + masked key + live activity log.
- **Chat:** OTP (phone, then code); order picker in plain language with no IDs; escalation;
  status tracker; call view with transcript and speaking indicator; works at 390 px.
- **Scorecard:** per-aggregator open cases, average time to fix, SLA breaches, repeat issues;
  overall L0 containment and L1 accuracy.
- **Presenter bar:** big elapsed timer, six scenario triggers, spawn 20, works on every screen.
