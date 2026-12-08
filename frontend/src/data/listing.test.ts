import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  editVerdict,
  postFix,
  returnCase,
  spawnCustomers,
  tick,
  triggerScenario,
} from "./engine";
import {
  INSTALL_CONFIRM_SECONDS,
  listingPause,
  listingToPause,
} from "./listing";
import type { DemoData } from "./state";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SEC = 1000;
const REVIEW_AT = T0 + 30 * SEC;
const FIX_AT = REVIEW_AT + 18 * 60 * SEC;
const NOVA_ESIM = "Nova 5G Unlimited eSIM";

/** One live case, investigated and waiting for L2. Scenario 3 has no owner until a reviewer edits it. */
function inReview(scenario: 3 | 5, owner?: string) {
  let d: DemoData = triggerScenario(createInitialData(T0), scenario, T0);
  const caseId = Object.values(d.cases).find((c) => c.openedAt === T0)!.id;
  d = tick(d, REVIEW_AT);
  if (owner)
    d = editVerdict(
      d,
      caseId,
      { owner: "aggregator", aggregatorId: owner },
      "majed",
      REVIEW_AT,
    );
  return { d, caseId };
}

function approved(scenario: 3 | 5, owner?: string) {
  const { d: before, caseId } = inReview(scenario, owner);
  const d = approve(before, caseId, "layla", REVIEW_AT);
  return { d, caseId, acId: d.cases[caseId].aggregatorCaseId! };
}

function fixed(scenario: 3 | 5, owner?: string) {
  const { d: before, caseId, acId } = approved(scenario, owner);
  const d = postFix(
    before,
    acId,
    { by: "nova-ops", note: "Released the profiles" },
    FIX_AT,
  );
  return { d, caseId };
}

describe("listingPause", () => {
  it("pauses nothing before a reviewer approves", () => {
    const { d, caseId } = inReview(5);
    expect(listingPause(d, d.cases[caseId], REVIEW_AT)).toBeUndefined();
  });

  it("pauses the lead order's product at the owning aggregator from the approval", () => {
    const { d, caseId } = approved(5);
    expect(listingPause(d, d.cases[caseId], REVIEW_AT + SEC)).toEqual({
      aggregatorId: "nova",
      product: {
        en: NOVA_ESIM,
        ar: "نوفا 5G بلا حدود (شريحة إلكترونية)",
      },
      status: "paused",
      pausedAt: REVIEW_AT,
    });
  });

  it("never pauses for a scenario with no comparison across aggregators", () => {
    const { d: sent, caseId } = approved(3, "nova");
    expect(sent.cases[caseId].aggregatorCaseId).toBeDefined();
    expect(listingPause(sent, sent.cases[caseId], REVIEW_AT)).toBeUndefined();
    const { d: done } = fixed(3, "nova");
    expect(
      listingPause(done, done.cases[caseId], FIX_AT + 60 * SEC),
    ).toBeUndefined();
  });

  it("never pauses an aggregator the comparison shows working", () => {
    const { d, caseId } = approved(5, "rawabi");
    expect(d.aggregatorCases[d.cases[caseId].aggregatorCaseId!]).toMatchObject({
      aggregatorId: "rawabi",
    });
    expect(listingPause(d, d.cases[caseId], REVIEW_AT)).toBeUndefined();
  });

  it("keeps verifying after the aggregator posts its fix: its word alone doesn't reopen the listing", () => {
    const { d, caseId } = fixed(5);
    const kase = d.cases[caseId];
    const verifying = {
      aggregatorId: "nova",
      status: "verifying",
      pausedAt: REVIEW_AT,
      fixPostedAt: FIX_AT,
    };
    expect(listingPause(d, kase, FIX_AT)).toMatchObject(verifying);
    const justBefore = FIX_AT + INSTALL_CONFIRM_SECONDS * SEC - 1;
    const pause = listingPause(d, kase, justBefore);
    expect(pause).toMatchObject(verifying);
    expect(pause?.reopenedAt).toBeUndefined();
  });

  it("goes back on sale once the first install confirms the fix", () => {
    const { d, caseId } = fixed(5);
    const reopenedAt = FIX_AT + INSTALL_CONFIRM_SECONDS * SEC;
    for (const now of [reopenedAt, reopenedAt + 60 * 60 * SEC])
      expect(listingPause(d, d.cases[caseId], now)).toMatchObject({
        status: "on_sale",
        pausedAt: REVIEW_AT,
        fixPostedAt: FIX_AT,
        reopenedAt,
      });
  });

  it("gives every case in an incident the same pause, named after the first report's order", () => {
    let d = spawnCustomers(createInitialData(T0), 4, 5, T0);
    const incident = Object.values(d.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    d = approve(d, incident.caseIds[0], "layla", REVIEW_AT);
    const pauses = incident.caseIds.map((id) =>
      listingPause(d, d.cases[id], REVIEW_AT),
    );
    expect(pauses[0]).toMatchObject({
      status: "paused",
      product: { en: NOVA_ESIM },
    });
    expect(new Set(pauses.map((p) => JSON.stringify(p))).size).toBe(1);
  });
});

describe("listingPause after a return", () => {
  it("lifts the pause when the aggregator returns the case: the proof is disputed", () => {
    const { d, caseId } = approved(5);
    const returned = returnCase(
      d,
      d.cases[caseId].aggregatorCaseId!,
      { by: "nova-ops", reason: "These profiles were released at 09:35." },
      REVIEW_AT + 60 * SEC,
    );
    expect(
      listingPause(returned, returned.cases[caseId], REVIEW_AT + 61 * SEC),
    ).toBeUndefined();
  });
});

describe("listingToPause", () => {
  it("names the listing an approval would pause", () => {
    const { d, caseId } = inReview(5);
    expect(listingToPause(d, d.cases[caseId])).toEqual({
      aggregatorId: "nova",
      product: {
        en: NOVA_ESIM,
        ar: "نوفا 5G بلا حدود (شريحة إلكترونية)",
      },
    });
  });

  it("names nothing when the owner is not a failing aggregator", () => {
    const unknown = inReview(3);
    expect(
      listingToPause(unknown.d, unknown.d.cases[unknown.caseId]),
    ).toBeUndefined();
    const noComparison = inReview(3, "nova");
    expect(
      listingToPause(noComparison.d, noComparison.d.cases[noComparison.caseId]),
    ).toBeUndefined();
    const working = inReview(5, "rawabi");
    expect(
      listingToPause(working.d, working.d.cases[working.caseId]),
    ).toBeUndefined();
  });
});
