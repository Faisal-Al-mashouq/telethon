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
