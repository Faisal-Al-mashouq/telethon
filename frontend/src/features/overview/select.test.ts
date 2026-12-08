import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import type { DemoData } from "@/data/state";
import type { Case, CustomerNotification } from "@/data/types";
import {
  esimAwaitingSnapshot,
  esimRunning,
  fullDemoSnapshot,
  openingSnapshot,
} from "@/test/sentinelFixture";
import {
  agentStats,
  approvalAudit,
  customersUpdated,
  dayPart,
  fixTimes,
  needsReview,
  openIncidents,
  overviewStats,
  ownerSplit,
  relayFunnel,
  sentinelSummary,
  slaHealth,
} from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);
const MIN = 60_000;
const HOUR = 60 * MIN;

const seeded = () => createInitialData(NOW);

/** A copy of the seed with one case changed. */
function withCase(d: DemoData, id: string, patch: Partial<Case>): DemoData {
  return {
    ...d,
    cases: { ...d.cases, [id]: { ...d.cases[id], ...patch } },
  };
}

describe("overviewStats", () => {
  it("counts the seeded queue: six waiting for review, one of them overdue", () => {
    const stats = overviewStats(seeded(), NOW);
    expect(stats.review).toBe(6);
    expect(stats.overdue).toBe(1);
  });

  it("counts cases L1 is still investigating, one per customer", () => {
    const d = seeded();
    const before = overviewStats(d, NOW).investigating;
    const started = withCase(d, "CR-24829", {
      stage: "investigating",
      investigationStartedAt: NOW - 1000,
    });
    expect(overviewStats(started, NOW).investigating).toBe(before + 1);
  });

  it("counts cases with an owner and aggregator cases past their SLA", () => {
    const stats = overviewStats(seeded(), NOW);
    expect(stats.withOwner).toBe(1);
    // Sahab's case was sent 7 hours ago on an 8-hour SLA; it isn't late yet.
    expect(stats.ownerOverdue).toBe(0);
    expect(overviewStats(seeded(), NOW + 2 * HOUR).ownerOverdue).toBe(1);
  });

  it("counts only fixes from the last 24 hours", () => {
    const d = seeded();
    // The seed holds two fixed cases; only one was fixed within the day.
    expect(overviewStats(d, NOW).fixed24h).toBe(1);
    const fixedNow = withCase(d, "CR-24790", { stage: "fixed", fixedAt: NOW });
    expect(overviewStats(fixedNow, NOW).fixed24h).toBe(2);
    expect(overviewStats(d, NOW + 2 * HOUR).fixed24h).toBe(0);
  });
});

describe("needsReview", () => {
  it("lists cases waiting on a reviewer, least time left first", () => {
    const rows = needsReview(seeded(), NOW, 10);
    expect(rows.map((r) => r.leadCaseId)).toEqual([
      "CR-24814",
      "CR-24811",
      "CR-24818",
      "CR-24826",
      "CR-24827",
      "CR-24829",
    ]);
  });

  it("leaves out cases L1 hasn't finished", () => {
    const d = withCase(seeded(), "CR-24814", {
      stage: "investigating",
      investigationStartedAt: NOW - 1000,
    });
    expect(needsReview(d, NOW).map((r) => r.leadCaseId)).not.toContain(
      "CR-24814",
    );
  });

  it("stops at the limit", () => {
    expect(needsReview(seeded(), NOW, 2)).toHaveLength(2);
  });
});

describe("openIncidents", () => {
  it("lists only incidents that aren't fixed or rejected", () => {
    const d = seeded();
    expect(openIncidents(d, NOW).map((r) => r.incident.id)).toEqual([
      "INC-0409",
    ]);
    const closed = ["CR-24818", "CR-24820", "CR-24823"].reduce(
      (acc, id) => withCase(acc, id, { stage: "fixed", fixedAt: NOW }),
      d,
    );
    expect(openIncidents(closed, NOW)).toEqual([]);
  });
});

describe("ownerSplit", () => {
  it("splits open cases by owner, in a fixed order", () => {
    const split = ownerSplit(seeded(), NOW);
    expect(split.map((s) => s.owner)).toEqual([
      "soob",
      "aggregator",
      "customer",
      "unknown",
    ]);
    // In review: s1 and s2 Soob, s6 Sahab, 3 × s4 Rawabi, s7 customer, s3 unknown.
    // With an owner: s6 Sahab.
    const count = Object.fromEntries(split.map((s) => [s.owner, s.count]));
    expect(count).toEqual({ soob: 2, aggregator: 5, customer: 1, unknown: 1 });
  });

  it("breaks the aggregators down, largest first", () => {
    const agg = ownerSplit(seeded(), NOW).find((s) => s.owner === "aggregator");
    expect(agg?.aggregators).toEqual([
      { id: "rawabi", count: 3 },
      { id: "sahab", count: 2 },
    ]);
  });

  it("counts a case L1 put on the customer's side", () => {
    const d = seeded();
    const onCustomer = withCase(d, "CR-24829", {
      verdict: { ...d.cases["CR-24829"].verdict, owner: "customer" },
    });
    const count = Object.fromEntries(
      ownerSplit(onCustomer, NOW).map((s) => [s.owner, s.count]),
    );
    expect(count.customer).toBe(2);
    expect(count.unknown).toBe(0);
  });

  it("leaves out cases still being investigated, fixed or rejected", () => {
    const d = withCase(seeded(), "CR-24811", { stage: "rejected" });
    const soob = ownerSplit(d, NOW).find((s) => s.owner === "soob");
    expect(soob?.count).toBe(1);
  });
});

describe("agentStats", () => {
  it("counts what L0 handed over and L1 decided in the last 24 hours", () => {
    const stats = agentStats(seeded(), NOW);
    // Nine seeded cases opened within the day; the two fixed ones are older.
    expect(stats.l0.handedOver).toBe(9);
    expect(stats.l1.verdicts).toBe(9);
    expect(stats.l1.avgConfidence).toBeGreaterThan(0);
    expect(stats.l1.avgConfidence).toBeLessThanOrEqual(1);
  });

  it("leaves out verdicts L1 hasn't reached yet", () => {
    const d = withCase(seeded(), "CR-24829", {
      stage: "investigating",
      investigationStartedAt: NOW - 1000,
    });
    expect(agentStats(d, NOW).l1.verdicts).toBe(8);
  });

  it("carries the 30-day containment and accuracy", () => {
    const stats = agentStats(seeded(), NOW);
    expect(stats.l0.containment).toBeGreaterThan(0.5);
    expect(stats.l1.accuracy).toBeGreaterThan(0.8);
  });

  it("has no average confidence when L1 decided nothing", () => {
    const d = { ...seeded(), cases: {} };
    expect(agentStats(d, NOW).l1.avgConfidence).toBeUndefined();
  });
});

describe("relayFunnel", () => {
  it("follows the last 24 hours down the relay, agreeing with the agent numbers", () => {
    const d = seeded();
    const funnel = relayFunnel(d, NOW, 19);
    expect(funnel.map((s) => s.stage)).toEqual(["l0", "l1", "l2", "owner"]);
    const count = Object.fromEntries(funnel.map((s) => [s.stage, s.count]));
    const agents = agentStats(d, NOW);
    // L0 talked to 19 it closed itself plus the 9 it handed over; L1 reached a verdict on
    // all 9; only CR-24790 has been approved on to its owner so far.
    expect(count).toEqual({ l0: 28, l1: 9, l2: 9, owner: 1 });
    expect(count.l1).toBe(agents.l0.handedOver);
    expect(count.l2).toBe(agents.l1.verdicts);
  });

  it("holds a case at L1 until its verdict is ready", () => {
    const d = withCase(seeded(), "CR-24829", {
      stage: "investigating",
      investigationStartedAt: NOW - 1000,
    });
    const count = Object.fromEntries(
      relayFunnel(d, NOW, 19).map((s) => [s.stage, s.count]),
    );
    expect(count.l1).toBe(9);
    expect(count.l2).toBe(8);
  });

  it("counts an approval as reaching the owner, but not a rejection", () => {
    const d = seeded();
    const approved = withCase(d, "CR-24811", { stage: "with_owner" });
    const rejected = withCase(d, "CR-24811", { stage: "rejected" });
    const owner = (x: DemoData) =>
      relayFunnel(x, NOW, 19).find((s) => s.stage === "owner")?.count;
    expect(owner(approved)).toBe(2);
    expect(owner(rejected)).toBe(1);
  });
});

describe("slaHealth", () => {
  it("splits the review queue by the same bands as the SLA timers", () => {
    const [review] = slaHealth(seeded(), NOW);
    expect(review.lane).toBe("review");
    // CR-24814 is 16 min over; CR-24811 has 10 min, the incident 45 and CR-24826 116 left;
    // CR-24827 and CR-24829 have over two hours.
    expect(review.counts).toEqual({ onTrack: 2, atRisk: 3, past: 1 });
    expect(review.total).toBe(overviewStats(seeded(), NOW).review);
  });

  it("splits the open aggregator cases, and agrees with the overdue count", () => {
    const owners = slaHealth(seeded(), NOW)[1];
    expect(owners.lane).toBe("owners");
    // Sahab's AC-1036 has an hour left; the two fixed cases are no longer open.
    expect(owners.counts).toEqual({ onTrack: 0, atRisk: 1, past: 0 });
    const later = NOW + 2 * HOUR;
    expect(slaHealth(seeded(), later)[1].counts.past).toBe(
      overviewStats(seeded(), later).ownerOverdue,
    );
  });
});

describe("customersUpdated", () => {
  const note = (
    customerId: string,
    kind: CustomerNotification["kind"],
    at: number,
  ): CustomerNotification => ({
    id: `n-${customerId}-${kind}-${at}`,
    caseId: "CR-24790",
    customerId,
    locale: "ar",
    kind,
    body: "…",
    at,
  });

  it("reads zero on a fresh seed, where nobody has been told anything yet", () => {
    expect(customersUpdated(seeded(), NOW)).toEqual({
      customers: 0,
      ack: 0,
      fixed: 0,
    });
  });

  it("counts each customer once, and each message by kind, within the last 24 hours", () => {
    const d = {
      ...seeded(),
      notifications: [
        note("c01", "ack", NOW - HOUR),
        note("c01", "fixed", NOW - 10 * MIN),
        note("c02", "ack", NOW - 2 * HOUR),
        note("c03", "fixed", NOW - 30 * HOUR),
      ],
    };
    expect(customersUpdated(d, NOW)).toEqual({
      customers: 2,
      ack: 2,
      fixed: 1,
    });
  });
});

describe("fixTimes", () => {
  it("measures every fix in the demo, open to fixed: the longest, the median and how many", () => {
    // The seed's two fixes took 3h 52m (CR-24772) and 1h 54m (CR-24701).
    expect(fixTimes(seeded())).toEqual({
      count: 2,
      longestMs: 232 * MIN,
      medianMs: 173 * MIN,
    });
  });

  it("has nothing to say before the first fix", () => {
    const d = seeded();
    const cases = Object.fromEntries(
      Object.entries(d.cases).filter(([, c]) => c.stage !== "fixed"),
    );
    expect(fixTimes({ ...d, cases })).toEqual({ count: 0 });
  });

  it("takes the middle fix when there is an odd number", () => {
    const d = withCase(seeded(), "CR-24790", {
      stage: "fixed",
      fixedAt: seeded().cases["CR-24790"].openedAt + 60 * MIN,
    });
    expect(fixTimes(d)).toMatchObject({ count: 3, medianMs: 114 * MIN });
  });
});

describe("approvalAudit", () => {
  it("checks that every case sent to an owner carries a person's approval", () => {
    expect(approvalAudit(seeded())).toEqual({
      sent: 3,
      approved: 3,
      without: 0,
    });
  });

  it("counts a case that joined an approved incident as approved", () => {
    const d = withCase(seeded(), "CR-24811", {
      stage: "with_owner",
      actions: [{ kind: "covered", by: "layla", at: NOW }],
    });
    expect(approvalAudit(d)).toEqual({ sent: 4, approved: 4, without: 0 });
  });

  it("would show a case that reached an owner without one", () => {
    const d = withCase(seeded(), "CR-24811", { stage: "with_owner" });
    expect(approvalAudit(d)).toEqual({ sent: 4, approved: 3, without: 1 });
  });
});

describe("sentinelSummary", () => {
  it("reads idle before anything is planted", () => {
    const s = sentinelSummary(openingSnapshot);
    expect(s.idle).toBe(true);
    expect(s.subscribers).toBe(12_000);
    expect(s.lead).toBeUndefined();
    expect(s.awaiting).toEqual({ count: 0, customers: 0 });
  });

  it("puts a fix that waits for a person, and its customers, in the Approve stage", () => {
    const s = sentinelSummary(esimAwaitingSnapshot);
    expect(s.idle).toBe(false);
    expect(s.awaiting).toEqual({ count: 1, customers: 312 });
    expect(s.lead).toMatchObject({ owner: "aggregator", confidence: 0.9 });
    expect(s.detectionP50Ms).toBe(380);
    expect(s.told).toBe(esimAwaitingSnapshot.counters.notificationsSent);
    expect(s.called).toBe(esimAwaitingSnapshot.counters.inboundContacts);
  });

  it("adds up the lines still being fixed across running incidents", () => {
    const s = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimRunning],
    });
    expect(s.fixing).toBe(
      esimRunning.remediation.pending + esimRunning.remediation.verifying,
    );
    expect(s.awaiting.count).toBe(0);
  });

  it("counts the lines handed to a person and those verified fixed", () => {
    const s = sentinelSummary(fullDemoSnapshot);
    expect(s.toPerson).toBe(fullDemoSnapshot.humanQueue.length);
    expect(s.verified).toBe(fullDemoSnapshot.counters.verified);
    expect(s.incidents).toBe(fullDemoSnapshot.incidents.length);
  });
});

describe("dayPart", () => {
  it("splits the day into morning, afternoon and evening", () => {
    const at = (h: number) => new Date(2026, 11, 7, h, 0).getTime();
    expect(dayPart(at(6))).toBe("morning");
    expect(dayPart(at(13))).toBe("afternoon");
    expect(dayPart(at(19))).toBe("evening");
    expect(dayPart(at(2))).toBe("evening");
  });
});
