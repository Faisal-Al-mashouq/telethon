# Review log

Fresh-reviewer rounds on the CaseRelay UI (Phase 3 of the handover). Each reviewer started with no
build context: only PRODUCT.md, the owner's brief, screenshots and code paths. P0/P1 findings are
fixed before the next round; P2s are fixed when cheap or listed as known gaps.

## Before round 1 (found while capturing the review set)

| Finding | Fix |
|---|---|
| Spawned customers pulled a case L1 was still investigating into their incident, breaking "grouping waits for L1". | `group()` only takes peers with a finished investigation; a late case joins when L1 finishes and still leads as first report (`engine.ts`, test in `engine.test.ts`). |
| Arabic evidence header rendered the trace label and id in the wrong order (`dir="ltr"` on the whole sentence). | Label stays RTL, only the id is an LTR run (`EvidencePanel.tsx`, test added). |
| Presenter "Incident" link opened the list, not the incident being demoed. | Opens the newest incident (`PresenterBar.tsx`, test added). |

## Round 1

Two fresh reviewers in parallel: design and accessibility (Impeccable critique/audit lens), and
break-ui plus the six guarantees (Emil break-ui lens). Screens captured live with a Playwright
script: base screens EN/AR, forced states, the full Scenario 5 run, and the unknown-owner case.

### Must-pass checks (reviewer 1, before fixes)

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | No RTL breaks | FAIL | `SM-DP+` reordered to `+SM-DP` in Arabic copy |
| 2 | WCAG AA contrast | FAIL | Text inputs' borders 1.58:1 |
| 3 | Keyboard-operable console | FAIL | No focus ring on the dark header; single-letter shortcuts with no off switch (2.1.4) |
| 4 | No order IDs to customers | PASS | |
| 5 | Every AI output shows confidence | FAIL | Queue chips, incident list, first report, agent messages |
| 6 | Nothing leaves without approval | PASS | |

### Fixed (P1)

| Finding | Fix |
|---|---|
| `SM-DP+` reordered in Arabic | Wrapped in LTR isolates in `scenarios.ts`; a test checks every Latin `+` term in Arabic copy |
| Focus invisible on ink surfaces | `[data-surface="ink"]` focus outline in the ink foreground |
| Portal focus ring at 18% opacity | Removed the custom ring; global outline applies. Table rows outline their link overlay |
| Text input borders 1.58:1 | New `--color-line-input` token on all five text fields |
| `A` approves from anywhere | Two-press keyboard approve, plus a shortcuts switch |
| Confidence missing on queue rows and incident list | AI tag with % next to the owner chip |
| Confidence missing on first report and agent messages | `confidence` on timeline events and thread messages, set by the engine |
| Toast covered the Activity panel | Moved to top-center under the header, 3 s |
| Listbox outlined the whole list | Ring on the active option only |

### Fixed (P2)

Edit form focuses the owner choice; internal "See it in the aggregator portal" link uses an arrow,
not the external-link icon; removed the empty gap above Activity in the decision rail; the
generic error message no longer talks about "the demo" or the presenter bar.

### Not changed

- "Chat L0 replies have no per-message confidence": by design. See DESIGN-DECISIONS, "Where AI
  confidence shows".
- "Warning/success tokens fail as text": the base `warning` (2.2:1) and `success` (4.39:1) colours
  are only used for dots, fills and borders next to text. Every text use is a `-fg` token
  (6.0:1 or better on every surface).
- "Review badge shows 5 in the forced empty state": `?state=empty` is a capture aid that forces one
  screen's state; the header badge reads the real queue. Left as is.
- "Fixed incident drops out of the list": not reproduced. `incidentRows` keeps closed incidents,
  sorted after open ones.
