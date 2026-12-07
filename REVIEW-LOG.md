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

### Must-pass checks (reviewer 2, break-ui and the six guarantees, before fixes)

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | No RTL breaks | PASS | One overflow: a long unbroken statement pushed the customer card wide (fixed) |
| 2 | WCAG AA contrast | Not checked | Covered by reviewer 1 |
| 3 | Keyboard-operable console | FAIL | Focus lost when Edit/Reject/Reassign closed; decided list had no visible focus |
| 4 | No order IDs to customers | PASS | |
| 5 | Every AI output shows confidence | PASS | |
| 6 | Nothing leaves without approval | FAIL | See the two P0s below |

### Fixed (P0, reviewer 2)

| Finding | Fix |
|---|---|
| After a person edited the owner (e.g. Sahab to Soob), customers were still told the AI's original owner. The message never matched what the human approved. | Customer messages are built from the approved verdict (`data/customerMessages.ts`). The scenario's tuned copy is used only when the routing matches; otherwise an owner-aware template. The rail now shows "What customers will read" before Approve, and the incident's update preview uses the same source. Tests in `customerMessages.test.ts`, `engine.test.ts`, `ActionRail.test.tsx`, `UpdatePreview.test.tsx`. |
| Customers who joined an incident after approval were sent and told with no human action on their case. | They are covered by the incident's standing approval, and the case now records it: a `covered` action naming the approver and the incident, shown in Activity as "Covered by the approval of INC-…". See DESIGN-DECISIONS. |

### Fixed (P1, reviewer 2)

| Finding | Fix |
|---|---|
| Focus dropped to `body` when an Edit/Reject/Reassign panel closed | Focus returns to the button that opened it, on Escape, Cancel and submit |
| Decided list had no focus ring (no selected option to ring) | The list itself rings when it has no active option |
| Long agent messages overflowed the thread | `break-words` and `min-w-0` on thread bubbles |
| Customer's free-text statement showed unmasked phone numbers and emails | Masked in staff views (last 2 digits, `x•••@•••`) until the reviewer reveals it, which is logged |
| A Soob-owned case had no way to close: nothing could post its fix | "Mark fixed and tell customers" in the rail, recorded as the reviewer's `fix_posted` |
| Chat tracker said "With provider", which named an internal step to the customer | "Being fixed" / "قيد الإصلاح". `StatusTracker.test.tsx` updated: an intended copy change. |

### Fixed (P2, reviewer 2)

Formatted counts and dates per locale; confidence capped at 99% (an AI never shows 100%);
letter shortcuts read by key position (`e.code`) so they work on an Arabic layout; distinct
"Reveal name" and "Reveal phone" labels; Arabic sent and edited lines reworded to avoid gendered
verb agreement; "No statement captured." for an empty statement; "Queue is clear" when no cases
remain; an edited verdict labels the confidence as "L1's original confidence"; long customer
and MCP lists show 50 rows then "Show more".

### Not changed (reviewer 2)

- "Approving a 0% verdict should need extra friction": the low-confidence banner already warns,
  an unknown owner blocks approval outright, and a named person still approves. Another
  confirmation would slow the common case without adding a decision.

## Round 2

Two fresh reviewers worked from the same brief and a new capture set (37 screens, EN and AR):
one design and accessibility review, one break-it review of the six guarantees and the data
paths.

### Must-pass checks (design reviewer, before fixes)

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | No RTL breaks | PASS with caveats | Arabic text inside English pages fell back to Arial instead of IBM Plex Sans Arabic (fixed) |
| 2 | WCAG AA contrast | PASS with caveats | Text-field border at the 3:1 edge (darkened) |
| 3 | Keyboard-operable console | FAIL | After Approve, Reject or Mark fixed the pressed button unmounted and focus fell to `body` (fixed) |
| 4 | No order IDs to customers | PASS | |
| 5 | Every AI output shows confidence | PASS | |
| 6 | Nothing leaves without approval | PASS | UI gate holds |

### Must-pass checks (break reviewer, before fixes)

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | No RTL breaks | PASS | Limited to the overflow cases it tried |
| 2 | WCAG AA contrast | Not checked | Covered by the design reviewer |
| 3 | Keyboard-operable console | PASS | From the code |
| 4 | No order IDs to customers | PASS | |
| 5 | Every AI output shows confidence | PASS with caveat | The portal didn't mark an edited verdict's confidence as L1's original (fixed) |
| 6 | Nothing leaves without approval | FAIL | See the P0s below |

### Fixed (P0)

| Finding | Fix |
|---|---|
| When the first reporter joined late and became the incident's lead case, the cases grouped with it had no approver to credit. | The approver is read from the incident's timeline (the last `approved` event), not from the lead case. Test in `engine.test.ts`. |
| After a human routed a case away from L1's owner, the "fixed" message still came from the scenario and named the original owner. | `customerFixed` uses the scenario copy only when the routing matches L1's finding. Otherwise it sends a neutral "the problem is fixed" in the customer's language. The rail previews both messages, "Now" and "When it's fixed". Tests in `customerMessages.test.ts` and `ActionRail.test.tsx`. |

### Fixed (P1)

| Finding | Fix |
|---|---|
| Focus lost after a decision | Focus moves to the outcome heading in the rail ("Approved and sent", "Verdict rejected", "Fixed…") when the stage changes and focus was in the rail or on `body` |
| Arabic in English pages rendered in Arial | `:lang(ar)` sets the Arabic font stack on the element itself, and the Latin Plex drops its Arial fallback metrics, which carried Arabic glyphs. Checked in the browser via computed fonts. |
| Chat had no `main` landmark, and status widgets were read twice by the live log | The conversation and composer sit in `<main>`; widgets under a bubble are `aria-live="off"` |
| `verdictEditedBy` wasn't copied to cases that joined later, so the scorecard counted them as unedited L1 calls | Copied on group and join. Test in `engine.test.ts`. |
| A long unbroken verdict or evidence description pushed the page wide | `wrap-anywhere` on titles and descriptions |
| Masking missed numbers split by dots or brackets, Arabic-Indic and Persian digits, and the customer's own name in their words | All three masked. Name masking matches whole words only, so "Ali" isn't masked for "Al Hana". Tests in `mask.test.ts` and `CustomerSummary.test.tsx`. |

### Fixed (P2)

- The armed Approve has its own ring and an inverted key hint.
- Text fields show a focus border instead of a faint shadow.
- Saving an unchanged edit closes it without logging an edit; an empty description shows an error.
- The portal labels an edited verdict's confidence as "L1's original confidence".
- Long update bubbles wrap in chat.
- The affected-customers scroller no longer repeats the section's landmark. Each row's reveal says "Reveal name and phone (logged)".
- The text-field border was darkened to `oklch(0.62 …)`.
- The SLA timer reads "Stopped after 18m" instead of "Stopped at 18m", which looked like a clock time. Four tests were updated: an intended copy change.
- The case ID in the queue is 12px, not 11px.
- The trace column headers are translated ("Span"/"Duration").
- The external-link icon is no longer mirrored in Arabic.
- MCP log summaries show in full on hover.
- Toasts moved to the bottom centre, above the presenter bar. The top covered the case header and the grouping beat.

### Not changed

- **"A rejected incident tells customers nothing."** By design. Rejecting means a person keeps
  investigating, so "Finding the cause" stays true, and nothing goes out without approved copy.
- **Evidence after a reroute still shows the scenario's trace.** This is a known gap. The real L1
  re-runs the investigation; the mock doesn't.
- **Two tabs can both run the mock agents and race.** This is a known gap; the demo uses one tab.
- **Any L2 can approve after a case is reassigned.** This is intended. Reassigning moves the
  work, not the authority.
- **The incident can grow while Approve is armed.** The second press must come within 4 s, and
  the preview shows the current customer count.
- **Turning the agent's auto mode on and off isn't logged.** It's a presenter control, not a
  case action. Known gap.
- **Other items moved to Phase 4 polish or known gaps:** error states drop the shell chrome;
  incidents table width at 1280 px; MCP endpoint truncation (it already has a title and a copy
  button); avatar initials in Latin in Arabic; presenter pill visible in chat.

## Round 3

Fresh reviewer on f5a30d2 (design/a11y plus a break-it pass). Screenshots: `scratchpad/round3/`, findings evidence in `scratchpad/round3-review/`.

### Must-pass checks (as found)

| # | Check | Result | Note |
|---|---|---|---|
| 1 | No RTL breaks | PASS | Arabic console and fixed incident mirror; SM-DP+ and phone numbers stay LTR. |
| 2 | WCAG AA contrast | PASS | Lowest text pair 5.08; Approve's Kbd hint at 4.53 (tight, fixed below). |
| 3 | Keyboard-operable console | FAIL | Default view (no `?case=`) lost focus on approve. |
| 4 | No order IDs to customers | PASS | |
| 5 | Every AI output shows confidence | FAIL (narrow) | Agent's fix on the incident timeline had no confidence. |
| 6 | Nothing leaves Soob without approval | FAIL | Holding A autorepeated past the two-press guard and approved the queue. |

### Fixed

- **P0, held A approved cases.** Key autorepeat counted as both presses, and in the default view each approval handed the next case the next repeat (7 approvals in one hold). The rail now ignores `e.repeat`, and the console holds the case it opened on instead of following the queue. Tests: ActionRail "never approves while A is held down", ConsoleScreen "doesn't let a held A run down the queue". Confirmed live: a hold only arms.
- **P1, default view lost focus on approve.** Same root cause: the decided case was swapped for the next one, remounting the rail. With the case held, focus reaches "Approved and sent". Test: ConsoleScreen "keeps the decided case on screen and focuses its outcome".
- **P2, agent fix without confidence on the timeline.** `postFix` passes the agent's confidence to the timeline event; the timeline shows the AI tag beside the Agent chip. Tests in engine and IncidentTimeline.
- **P2, G did nothing while L1 investigates.** Shortcuts now mirror the buttons: G works during investigation, A/E/R once it's done. Test added.
- **P2, Escape stole focus from anywhere.** Escape only closes a panel when focus is in the rail (or nowhere). Test added.
- **P2, Kbd hint contrast.** Solid `accent-hover` background, white text, well above 4.5:1 in rest and hover.

### Must-pass checks (after fixes)

All six pass. Not covered: screen-reader output, live Arabic chat at 390px, cross-tab localStorage races (known gap).

## Final review

Fresh reviewer after the polish and motion passes (commit 0227bcf). It walked Scenario 5 in one tab with motion on and reduced, and the chat at 390px in EN and AR through to the post-fix update. No console errors. Evidence: `scratchpad/final-review/` (report in `report.md`).

### Must-pass checks (as found)

| # | Check | Result | Note |
|---|---|---|---|
| 1 | No RTL breaks | PASS | Chat, console (incl. unknown owner), aggregator case, MCP, incidents, scorecard and the fixed incident mirror. Phone numbers, SM-DP+ and IDs stay LTR. |
| 2 | WCAG AA contrast | PASS | Script over every text element on 12 screens and states. Lowest pair 5.06:1 (`fg-subtle` on `danger-soft`). |
| 3 | Keyboard-operable console | PASS | 34 tab stops, each with a visible outline. E/R/G open and focus their panel; Escape returns focus. |
| 4 | No order IDs to customers | PASS | Text and `aria-label`/`title`/`alt`/`placeholder`/`value` searched for `ORD-`, `CR-`, `AC-`, `INC-` at every chat step, EN and AR. |
| 5 | Every AI output shows confidence | PASS | Verdict, queue tags, unknown owner 31%, order match, the agent's fix, incidents. |
| 6 | Nothing leaves Soob without approval | PASS | `approve` refuses an unknown owner; only `approve` creates aggregator cases; `postFix` only acts on those. |

### Fixed

- **P1, no flash when the open case joins an incident.** The count chip only mounts once the case has an incident, so its own watcher saw 21 as the first value. `CaseHeader` now watches the group size itself and passes `grew` to `CustomerCount`. Tests: CaseHeader "flashes the customer count when the open case joins an incident", "doesn't flash the count when a grouped case is opened".
- **P1, Arabic routes had English tab titles.** Every page now exports `generateMetadata = pageTitle(page)` (`src/i18n/pageTitle.ts`), reading `common.pageTitle.*` in the route's language. Test: `src/i18n/pageTitle.test.ts`. Confirmed live: `/ar/chat` is "محادثة الدعم · CaseRelay".
- **P2, the staff "Approved and sent" toast showed on the customer chat.** The Toaster isn't mounted on `/{lang}/chat`, and entering the chat dismisses any open toast. Test: AppProviders "keeps staff toasts off the customer chat".
- **P2, same-tab links used the external-link icon.** "Open in console" and "Open in portal" use an arrow that flips in RTL. Tests in IncidentHeader and OwnerStatus.
- **P2, tatweel seam "التحديثات بـالعربية".** Now "التحديثات باللغة العربية". Test in StatusTracker.
- **P2, two paint-property transitions.** The CallView speaking ring is its own layer that fades with opacity; the InvestigatingSteps row no longer transitions its background (the tick marks the change). Tests in CallView and InvestigatingSteps.
- **P2, reduced motion left `transition: all` at 0.01ms.** Non-exempt elements now get `transition: none`.
- **P2, J/K disagreed at the end of the review list.** The list no longer handles letters; J/K always go through the screen-wide shortcut, so they cross into Decided the same way and obey the shortcuts switch. Arrow keys, Home and End stay with the list. Tests: CaseQueue "leaves J and K to the screen-wide shortcuts", ConsoleScreen "ignores J in the focused queue when shortcuts are off".
- **P2, stale comment** in ActionRail removed.

### Not changed

- The 900ms colour-only flash and the tick from `scale(0.6)`: kept in the review-animations pass, and the reviewer passed both.
- The queue's teal "L1 investigating" chip: the reviewer didn't flag it (see DESIGN-DECISIONS).

### Must-pass checks (after fixes)

All six pass. Suite: 89 files, 537 tests. Not covered: screen readers, real mobile devices, CPU throttling, widths other than 1440/390, two-tab races (known gap).

## Backend review (PR #5)

Isolated reviewers read the FastAPI port and its routes before merging. Every finding was fixed with a test written first (8196a2f):

- Decisions that change nothing (a second approve, or an edit, reject, reassign, mark-fixed or post-fix with no effect) answered a silent 200. They now answer 409.
- Past `MAX_CASES`, the 409 body carries `"code": "demo_full"`, because only a reset helps.
- Free text is capped at 2000 characters and chat appends at 20 messages. `postFix.by` must be a person on that aggregator's ops team.
- Repeated aggregator reads within 30 s are coalesced into one log entry, and the API's MCP log is capped at 200 entries.
- An oversized body gets a JSON 413 inside CORS. A request whose body no route reads (the stream) sees a disconnect instead of an exception.
- Production refuses to start without `FRONTEND_ORIGIN` and an aggregator token.
- The Docker base image is pinned to `python:3.13.7`. `.env.example` documents `WEB_CONCURRENCY` and the Scenario 5 walk's `CASERELAY_API_URL`.

The front end was then updated to handle the new 409 and 413 answers (e22ea71).

## After the calm redesign

No review round has run on the calm redesign (809db5a..42f50d4) or the portal entry (591037e), and the six must-pass checks above haven't been re-run. Suites now: front end 124 files, 894 tests; backend 376 tests.
