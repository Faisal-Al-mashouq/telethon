import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  spawnCustomers,
  triggerScenario,
} from "./engine";
import { investigationSeconds } from "./scenarios";
import {
  aggregatorCaseList,
  caseGroup,
  customerStatus,
  decidedQueue,
  investigationProgress,
  reviewQueue,
  revealedBy,
  scorecard,
  stageAt,
} from "./selectors";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SEC = 1000;

function triggered(scenario: 1 | 5 = 5) {
  const d = triggerScenario(createInitialData(T0), scenario, T0);
  const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
  return { d, c };
}

describe("stageAt and investigationProgress", () => {
  it("turns an investigating case into review once L1's last step is done", () => {
    const { c } = triggered();
    const done = c.investigationStartedAt + investigationSeconds(5) * SEC;
    expect(stageAt(c, done - 1)).toBe("investigating");
    expect(stageAt(c, done)).toBe("review");
    expect(investigationProgress(c, done - 1).finished).toBe(false);
    expect(investigationProgress(c, done).finished).toBe(true);
  });

  it("counts completed steps as time passes", () => {
    const { c } = triggered();
    const { completed: before } = investigationProgress(
      c,
      c.investigationStartedAt,
    );
    const { completed: later, steps } = investigationProgress(
      c,
      c.investigationStartedAt + 6 * SEC,
    );
    expect(later).toBeGreaterThan(before);
    expect(later).toBeLessThan(steps.length);
  });
});

describe("reviewQueue", () => {
  it("lists open work with the least SLA time first, one entry per incident", () => {
    const q = reviewQueue(createInitialData(T0), T0);
    expect(q.map((e) => e.leadCaseId)).toEqual([
      "CR-24814",
      "CR-24811",
      "CR-24818",
      "CR-24826",
      "CR-24827",
      "CR-24829",
    ]);
    expect(q.find((e) => e.incidentId === "INC-0409")).toMatchObject({
      kind: "incident",
      customerCount: 3,
    });
    for (let i = 1; i < q.length; i++)
      expect(q[i].slaDueAt).toBeGreaterThanOrEqual(q[i - 1].slaDueAt);
  });

  it("shows a fresh case as investigating", () => {
    const { d, c } = triggered();
    expect(
      reviewQueue(d, T0 + SEC).find((e) => e.leadCaseId === c.id)?.stage,
    ).toBe("investigating");
  });

  it("drops a case once it is approved and moves it to the decided list", () => {
    const d = approve(createInitialData(T0), "CR-24811", "layla", T0 + SEC);
    expect(
      reviewQueue(d, T0 + SEC).some((e) => e.leadCaseId === "CR-24811"),
    ).toBe(false);
    expect(decidedQueue(d)[0]).toMatchObject({
      leadCaseId: "CR-24811",
      stage: "with_owner",
    });
  });
});

describe("caseGroup", () => {
  it("returns every case in the incident, first report first", () => {
    const d = createInitialData(T0);
    expect(caseGroup(d, d.cases["CR-24820"]).map((c) => c.id)).toEqual([
      "CR-24818",
      "CR-24820",
      "CR-24823",
    ]);
    expect(caseGroup(d, d.cases["CR-24811"])).toHaveLength(1);
  });
});

describe("customerStatus", () => {
  it("walks the four customer-facing steps", () => {
    const { d, c } = triggered(1);
    expect(customerStatus(c, T0 + SEC)).toBe("received");
    expect(customerStatus(c, T0 + 5 * SEC)).toBe("diagnosing");
    expect(customerStatus(d.cases["CR-24790"], T0)).toBe("with_provider");
    expect(customerStatus(d.cases["CR-24772"], T0)).toBe("fixed");
  });
});

describe("aggregatorCaseList", () => {
  it("puts open cases first by deadline, fixed cases after", () => {
    let d = createInitialData(T0);
    d = spawnCustomers(d, 3, 5, T0);
    const lead = Object.values(d.cases).find(
      (c) => c.scenarioId === 5 && stageAt(c, T0 + SEC) === "review",
    )!;
    d = approve(d, lead.id, "layla", T0 + SEC);
    const list = aggregatorCaseList(d, "nova");
    expect(list[0].status).toBe("new");
    expect(list.at(-1)?.status).toBe("fixed");
  });
});

describe("scorecard", () => {
  it("gives one row per aggregator and rates between 0 and 1", () => {
    const s = scorecard(createInitialData(T0), T0);
    expect(s.rows.map((r) => r.aggregatorId)).toEqual([
      "nova",
      "rawabi",
      "sahab",
    ]);
    for (const rate of [s.l0Containment, s.l1Accuracy]) {
      expect(rate).toBeGreaterThan(0);
      expect(rate).toBeLessThanOrEqual(1);
    }
    for (const r of s.rows) expect(r.avgFixMinutes).toBeGreaterThan(0);
  });
});

describe("revealedBy", () => {
  it("names who revealed the customer's details", () => {
    const c = createInitialData(T0).cases["CR-24811"];
    expect(revealedBy(c)).toBeUndefined();
    expect(
      revealedBy({
        ...c,
        actions: [{ kind: "revealed", by: "majed", at: T0 }],
      }),
    ).toBe("majed");
  });
});
