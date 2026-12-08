# Overview: "The relay, live"

The Overview is the first screen a judge, a Soob lead or the L2 reviewer sees. In ten seconds it
has to say what CaseRelay does and what it has achieved, and still be the reviewer's home.

## Thesis

Show CaseRelay's own story. The page title is the product in one line, with "AI investigates; a
person approves every diagnosis" under it; the greeting and date sit at the end of the row. Under
it, the relay is drawn as a live five-stage pipeline: **Report** (L0, AI) → **Diagnose** (L1, AI)
→ **Approve** (L2, you) → **Fix** (the owner: Soob or an aggregator) → **Tell** (the customer).
"Detect" is kept for Sentinel only, so reactive (a customer reports) and proactive (Sentinel
finds) never share a word. Each stage leads with what it did in the last 24 hours and says what
sits there now underneath; Approve leads with what waits for the reviewer, and is the only
accented stage, because nothing leaves Soob without a person. Sentinel runs as a second,
proactive lane under the same stages, with no arrow into L1. A four-item proof strip, titled like
the relay and with figures at least as large as the stages', answers "what did it achieve". The
reviewer's work lists sit below. Every card sits on the opaque surface Sentinel and Scorecard use
(`border-line bg-surface shadow-e1`), so small text never lies on the page gradient.

The stage cards are drawn like the old stat tiles, which the product owner asked to keep: a
white card, the big figure (1.75rem) on the start side and a seven-day trend line (`TileTrend`,
88 × 28) on the end side of the same row. Each line is six seeded days from
`stageHistory` (`data/overviewHistory.ts`, at the seed's scale of about nine cases a day), then
today's live figure as a dot, so it always ends on the number beside it. The six seeded days are
drawn dashed and the step into today solid, so each card shows where the sample ends. Each stage
has its own six-day shape (the queue moves apart from what was opened; Fix and Tell trail
Diagnose by about a day), so the five lines don't read as one copied zigzag. The hero legend says
it once ("[Sample] Seeded history, and each trend line except today's dot"), and each line's
label reads "Sample trend, last 7 days, oldest first: … Today, live: 6." Report and Diagnose link
out; their link takes its name from the whole card (step, AI tag, figure, trend label, unit,
"+19 … Sample"), then "Open Agents" or "Open Review", so screen readers hear the sample too.
A Sample tag on every card would put five more beside Report's own, so the legend carries it.
Today's dot is in the accent on Approve only; elsewhere it is ink. Time runs left to right in
Arabic too, so in RTL the dot sits next to the figure.

## Wireframe (1440 × 900, EN; AR mirrors, digits stay Western)

```
CaseRelay relays every complaint to whoever                         Good morning, Layla
owns the fault, and back to the customer.                            Tuesday 8 December
AI investigates; a person approves every diagnosis.                      ● Sentinel live
┌ THE RELAY, LIVE ─────── [AI] agent  [Person] you  [Sample] seeded, each trend but today's dot ┐
│ 1 REPORT [AI]   › 2 DIAGNOSE [AI] › ╔3 APPROVE [Person]╗ › 4 FIX        › 5 TELL        │
│ L0 front door     L1 investigator   ║L2 · You          ║   Owner          Customer       │
│ 9       ╱╲_╱‾•    9      _╱‾╲_•     ║6     ╱╲╱╲_•      ║   1   ╱╲‾‾╲•     2   ╲╱‾‾╲•     │
│ opened · 24 h     diagnosed · 24 h  ║waiting for you   ║   fixed · 24 h   told · 24 h    │
│ +19 on its own    0 investigating   ║● 1 past SLA      ║   1 with owners  2 updates: 1  │
│ [Sample]            now             ║[Review 6 →]      ║     now          on approval, 1 │
│                                     ║                  ║                  on fix         │
│ ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ │
│ ◎ Sentinel · finds faults before anyone calls                          Open Sentinel ↗ │
│ 2 incidents      Nova Mobile      1 fix waits for   0 fixing         37 customer       │
│ ● Open: 1 ·      [AI] 90%         a person · 312    37 verified      updates sent      │
│ ● Fixed: 1                                                           0 contacts        │
│ 349 hit · 0.4 s                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
WHAT IT ACHIEVED
┌ Hours, not days ─┐┌ A person approves ┐┌ Found before the call ┐┌ AI you can check ───┐
│ 3h 52m           ││ 3 of 3            ││ 349                   ││ 9 of 9              │
│ longest fix ·    ││ relay diagnoses   ││ found by Sentinel,    ││ verdicts with       │
│ 2 on record      ││ approved by a     ││ not by a call         ││ evidence · 3 under  │
│ 2 of 2 seeded    ││ person · 3 seeded ││ 0 contacts from them  ││ 60% flagged · [AI]  │
│                  ││ Sentinel: 1 big   ││                       ││ avg 75% · kept 87%  │
│                  ││ fix waits · 312   ││                       ││ [Sample]            │
└──────────────────┘└───────────────────┘└───────────────────────┘└─────────────────────┘
Needs your review                          | SLA health + Open incidents
Where open cases sit                       | AI agents: knowledge, settings and tools ↗
Sources: synthetic demo data. Live = this demo's state (and Sentinel's). Sample = seeded history.
```

Sentinel states (`useSentinelSnapshot`): **off** in local mode (no lane, no pulse, three proof
cards, no word about Sentinel anywhere, sources line without "and from Sentinel"); **pending**
until the first answer (the lane and the fourth card hold their place and say "Connecting…", so
the page doesn't jump); **live**; **lost** only after three polls in a row fail (a quiet "not
answering · retrying" line in place). A blip keeps the last snapshot. Polls never overlap: a tick
is skipped while a request is still out. Idle: the lane is one line, "All clear · 12,000 lines
watched" (the only place the count appears), and the fourth card's figure slot reads "Watching"
over "Nothing found yet. Customers hit by a fault show here once Sentinel finds it." (no zero,
no repeated count), so it doesn't read as a missing tile.

With no cases, the header and Sentinel's lane stay above the empty state.

## Data, per section

| Section               | Source                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header                | static i18n `overview.headline` (h1) and `overview.thesis`; greeting, date and Sentinel pulse in the aside                                                                                  |
| 1 Report              | `agentStats().l0.handedOver` (cases opened in 24 h); `l0ResolvedLast24h` with a **Sample** tag. Links to Agents                                                                             |
| Stage trends          | `stageTrends(stats, agents, told)`: `stageHistory[stage]` (six seeded days, **Sample**, said in the legend and each line's label), then the stage's live figure                             |
| 2 Diagnose            | `agentStats().l1.verdicts` (24 h); `overviewStats().investigating` (now) underneath. Links to Review                                                                                         |
| 3 Approve             | `overviewStats().review` / `.overdue` (now). Sentinel's waiting fix shows in the lane only                                                                                                  |
| 4 Fix                 | `overviewStats().fixed24h`; `withOwner` (now) and `ownerOverdue` underneath. No link: no page lists cases with owners                                                                       |
| 5 Tell                | `customersUpdated()`: distinct customers in `d.notifications` within 24 h (the figure), and the updates by kind (the split: "4 updates: 2 on approval, 2 on fix", which adds up even when one customer is told twice). The seed carries the updates its approved and fixed cases already sent, so Fix and Tell agree on load |
| Sentinel lane         | `sentinelSummary(snapshot)`: the incidents Sentinel lists, in its page's status words (`statuses`, or a lone incident's chip text: after an approved fix, "1 incident · Fixed · 3 with a person", never "open"), affected, owners of the open incidents (one chip each, or the lead's chip and confidence), fixes awaiting or approved by a person, `humanQueue`, fixing/verified, `notificationsSent`, `inboundContacts`. Fixing is drawn neutral, not in the accent |
| Hours, not days       | `fixTimes()`: longest and median of `fixedAt - openedAt` over fixed cases, with n and how many came with the seed. "Before: days, by email" stays words only                                 |
| A person approves     | `approvalAudit()`: cases with an owner or fixed, how many carry an `approved`/`covered` action, and how many were seeded. Sentinel line: big fixes approved, or waiting, or the rule        |
| Found before the call | `metrics.affectedCustomers` (found by Sentinel, not by a call) and `counters.inboundContacts`                                                                                               |
| AI you can check      | `agentStats().l1.withEvidence` of `.verdicts`, `.low` (under 60%, the console's low band), `avgConfidence` (AI tag, worded as L1's own); `scorecard().l1Accuracy` with a **Sample** tag      |
| Work lists            | `NeedsReview`, `SlaHealth`, `OpenIncidents`, `OwnerSplit`                                                                                                                                   |

Relay and Sentinel customer counts are never added together. The screen-reader sentence under
the hero is built from one plural message per number (`hero.summary.*`), so Arabic gets the
right form for each (فُتحت 9 حالات، وأُصلحت واحدة، ووصل التحديث إلى عميلين).

In Arabic the five steps are البلاغ، التشخيص، الاعتماد، الإصلاح، التحديث, and card 5 is named
إخطار العميل, so the relay never starts and ends on look-alike words (البلاغ and الإبلاغ). The lane
and Sentinel's page both call the person who takes a line موظف.

## Removed

- `StatTiles` (four generic counters): each number now sits in its hero stage. Their look and
  `TileTrend` came back as the stage cards' style, with `stageHistory` in place of `tileHistory`.
- `SentinelTile` (one-line strip): replaced by the Sentinel lane; its polling moved into
  `useSentinelSnapshot`.
- `RelayFunnel` (the bottom card) and its `relayFunnel` selector: the relay is now the hero.
- `AgentsStrip`: L0 and L1 figures moved into stages 1 and 2 and the proof strip; a link card
  to the Agents page remains.
