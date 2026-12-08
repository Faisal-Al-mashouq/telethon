# Overview: "The relay, live"

The Overview is the first screen a judge, a Soob lead or the L2 reviewer sees. In ten seconds it
has to say what CaseRelay does and what it has achieved, and still be the reviewer's home.

## Thesis

Show CaseRelay's own story. One line says what the product is. Under it, the relay is drawn as a
live five-stage pipeline: **Detect** (L0, AI) → **Diagnose** (L1, AI) → **Approve** (L2, you) →
**Fix** (the owner: Soob or an aggregator) → **Tell** (the customer). Approve is the only accented
stage, because nothing leaves Soob without a person. Sentinel runs as a second, proactive lane
under the same stages, with no arrow into L1. A four-item proof strip answers "what did it
achieve". The reviewer's work lists sit below, unchanged.

## Wireframe (1440 × 900, EN; AR mirrors, digits stay Western)

```
Good morning, Layla                                   ● Sentinel live · 12,000 watched
CaseRelay relays every complaint to whoever owns the fault,          Tuesday 8 December
and back. AI investigates; a person approves every diagnosis.
┌ THE RELAY, LIVE ───────────────────────────── [AI] agent  [Person] you  [Sample] seeded ┐
│ 1 DETECT [AI]   › 2 DIAGNOSE [AI] › ╔3 APPROVE [Person]╗ › 4 FIX        › 5 TELL        │
│ L0 front door     L1 investigator   ║L2 · You          ║   Owner          Customer       │
│ 9                 0                 ║6                 ║   1              0              │
│ opened · 24 h     investigating now ║waiting for you   ║   with owners    told · 24 h    │
│ +19 on its own    9 diagnosed · 24h ║● 4 past SLA      ║   ● 1 past SLA   sent on        │
│ [Sample]                            ║[Review 6 →]      ║                  approval & fix │
│ ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ │
│ ◎ Sentinel · finds faults before anyone calls                          Open Sentinel ↗ │
│ 1 incident      Nova Mobile      1 fix waits for   0 fixing         312 told first    │
│ 312 customers   [AI] 92%         a person · 312    0 verified       0 called us       │
└────────────────────────────────────────────────────────────────────────────────────────┘
┌ Hours, not days ─┐┌ A person approves ┐┌ Found before the call ┐┌ AI you can check ───┐
│ 3h 52m           ││ 3 of 3            ││ 312                   ││ 75%  [AI]           │
│ every fix in this││ relay diagnoses   ││ told before they      ││ avg L1 confidence   │
│ demo (2 fixes)   ││ sent by a person  ││ called · 0 called us  ││ kept 87% [Sample]   │
└──────────────────┘└───────────────────┘└───────────────────────┘└─────────────────────┘
Needs your review (unchanged)              | SLA health + Open incidents (unchanged)
Where open cases sit (unchanged)           | AI agents: knowledge, settings and tools ↗
Sources: synthetic demo data. Live = this demo's state. Sample = seeded 30-day history.
```

Sentinel idle: the lane is one line, "All clear · 12,000 lines watched". Sentinel offline or
local mode: the lane, the header pulse and "Found before the call" are hidden; nothing reads 0.

## Data, per section

| Section               | Source                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header thesis         | static i18n `overview.thesis`                                                                                                                                                               |
| Header pulse          | Sentinel `GET /state`: `live.subscribers`, polled every 5 s by `useSentinelSnapshot` (no second stream)                                                                                     |
| 1 Detect              | `agentStats().l0.handedOver` (cases opened in 24 h); `l0ResolvedLast24h` with a **Sample** tag                                                                                              |
| 2 Diagnose            | `overviewStats().investigating` (now); `agentStats().l1.verdicts` (24 h)                                                                                                                    |
| 3 Approve             | `overviewStats().review` / `.overdue`; Sentinel `awaiting_approval` incidents as a separate line                                                                                            |
| 4 Fix                 | `overviewStats().withOwner` / `.ownerOverdue`; `fixed24h`                                                                                                                                   |
| 5 Tell                | `customersUpdated()`: distinct customers in `d.notifications` within 24 h, by kind                                                                                                          |
| Sentinel lane         | `sentinelSummary(snapshot)`: incidents, affected, owner + confidence of the newest incident, fixes awaiting a person, `humanQueue`, fixing/verified, `notificationsSent`, `inboundContacts` |
| Hours, not days       | `fixTimes()`: longest and median of `fixedAt - openedAt` over fixed cases, with n and "in this demo". "Before: days, by email" stays words only                                             |
| A person approves     | `approvalAudit()`: cases with an owner or fixed, and how many carry an `approved`/`covered` action. Scoped to relay diagnoses; Sentinel's small fixes run on their own                      |
| Found before the call | `notificationsSent` and `inboundContacts`; hidden when Sentinel is offline                                                                                                                  |
| AI you can check      | `agentStats().l1.avgConfidence` (live, AI tag); `scorecard().l1Accuracy` with a **Sample** tag                                                                                              |
| Work lists            | `NeedsReview`, `SlaHealth`, `OpenIncidents`, `OwnerSplit`, unchanged                                                                                                                        |

Relay and Sentinel customer counts are never added together.

## Removed

- `StatTiles` and `TileTrend` (four generic counters with sample sparklines): each number now
  sits in its hero stage. `tileHistory` and `lastSevenDays` go with them.
- `SentinelTile` (one-line strip): replaced by the Sentinel lane; its polling moved into
  `useSentinelSnapshot`.
- `RelayFunnel` (the bottom card): the relay is now the hero.
- `AgentsStrip`: L0 and L1 figures moved into stages 1 and 2 and the proof strip; a link card
  to the Agents page remains.
