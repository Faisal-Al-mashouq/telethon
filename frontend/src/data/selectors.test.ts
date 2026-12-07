import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  reassign,
  spawnCustomers,
  triggerScenario,
} from "./engine";
import { investigationSeconds } from "./scenarios";
import {
  aggregatorCaseList,
  caseGroup,
  customerStatus,
  decidedQueue,
  filterQueue,
  investigationProgress,
  isFiltering,
  noFilter,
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

describe("filterQueue", () => {
  const d = createInitialData(T0);
  const ids = (filter: Partial<typeof noFilter>, data = d, now = T0) =>
    filterQueue(
      data,
      reviewQueue(data, now),
      { ...noFilter, ...filter },
      now,
    ).map((e) => e.leadCaseId);

  it("keeps everything with no filter", () => {
    expect(isFiltering(noFilter)).toBe(false);
    expect(ids({})).toHaveLength(6);
  });

  it("finds a customer by phone however it is typed", () => {
    for (const query of [
      "0507734520",
      "+966507734520",
      "+966 50 773 4520",
      "507 734",
      "٠٥٠٧٧٣٤٥٢٠",
    ])
      expect(ids({ query }), query).toEqual(["CR-24827"]);
  });

  it("finds a case by customer name in either language, title, case or incident id", () => {
    expect(ids({ query: "fahad" })).toEqual(["CR-24827"]);
    expect(ids({ query: "فهد" })).toEqual(["CR-24827"]);
    expect(ids({ query: "port-in" })).toEqual(["CR-24814"]);
    expect(ids({ query: "cr-24811" })).toEqual(["CR-24811"]);
    expect(ids({ query: "inc-0409" })).toEqual(["CR-24818"]);
  });

  it("matches an incident through any of its cases", () => {
    expect(ids({ query: "CR-24820" })).toEqual(["CR-24818"]);
    expect(ids({ query: "nothing like this" })).toEqual([]);
  });

  it("filters by fault owner, channel and assignee", () => {
    expect(ids({ owner: "customer" })).toEqual(["CR-24827"]);
    expect(ids({ channel: "voice" })).toEqual([
      "CR-24811",
      "CR-24818",
      "CR-24826",
    ]);
    expect(ids({ assignee: "majed" })).toEqual([]);
    const moved = reassign(d, "CR-24811", "majed", "layla", T0);
    expect(ids({ assignee: "majed" }, moved)).toEqual(["CR-24811"]);
  });

  it("keeps only work past its SLA when asked", () => {
    const late = createInitialData(T0);
    late.cases["CR-24829"].slaDueAt = T0 - 1;
    expect(isFiltering({ ...noFilter, pastSla: true })).toBe(true);
    expect(ids({ pastSla: true }, late)).toContain("CR-24829");
    expect(ids({ pastSla: true }, late)).not.toContain("CR-24827");
  });

  it("combines filters", () => {
    expect(ids({ channel: "chat", query: "fahad" })).toEqual(["CR-24827"]);
    expect(ids({ channel: "voice", query: "fahad" })).toEqual([]);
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
