import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import type { DemoData } from "@/data/state";
import type { Case, CustomerNotification } from "@/data/types";
import { stageHistory } from "@/data/overviewHistory";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import {
  esimAwaitingSnapshot,
  esimDone,
  esimIncident,
  esimRunning,
  fullDemoSnapshot,
  silentIncident,
  openingSnapshot,
  paymentIncident,
} from "@/test/sentinelFixture";
import {
  agentStats,
  approvalAudit,
  customersUpdated,
  dayPart,
  fixTimes,
  laneStatus,
  needsReview,
  openIncidents,
  overviewStats,
  ownerSplit,
  sentinelSummary,
  slaHealth,
  stageTrends,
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

  it("counts the verdicts that carry evidence, and the low-confidence ones flagged for a closer look", () => {
    const d = seeded();
    const stats = agentStats(d, NOW);
    expect(stats.l1.withEvidence).toBe(stats.l1.verdicts);
    // Under 60%: the owner-unknown verdict (31%, CR-24829) and the two port-in ones (58%).
    expect(stats.l1.low).toBe(3);
    const unsure = withCase(d, "CR-24811", {
      verdict: { ...d.cases["CR-24811"].verdict, confidence: 0.4 },
    });
    expect(agentStats(unsure, NOW).l1.low).toBe(4);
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

  it("agrees with the Fix stage on a fresh seed: the customer whose case was fixed was told", () => {
    const d = seeded();
    const told = customersUpdated(d, NOW);
    expect(overviewStats(d, NOW).fixed24h).toBeGreaterThan(0);
    expect(told.fixed).toBeGreaterThanOrEqual(overviewStats(d, NOW).fixed24h);
    // CR-24790's approval (7 h ago) and CR-24772's fix (23 h ago); the rest are older.
    expect(told).toEqual({ customers: 2, updates: 2, ack: 1, fixed: 1 });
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
      updates: 3,
      ack: 2,
      fixed: 1,
    });
  });

  it("counts updates apart from customers, so the split adds up when one customer is told twice", () => {
    const d = {
      ...seeded(),
      notifications: [
        note("c01", "ack", NOW - HOUR),
        note("c01", "fixed", NOW - 10 * MIN),
      ],
    };
    const told = customersUpdated(d, NOW);
    expect(told.customers).toBe(1);
    expect(told.updates).toBe(told.ack + told.fixed);
    expect(told).toEqual({ customers: 1, updates: 2, ack: 1, fixed: 1 });
  });
});

describe("fixTimes", () => {
  it("measures every fix in the demo, open to fixed: the longest, the median and how many", () => {
    // The seed's two fixes took 3h 52m (CR-24772) and 1h 54m (CR-24701).
    expect(fixTimes(seeded())).toEqual({
      count: 2,
      seeded: 2,
      longestMs: 232 * MIN,
      medianMs: 173 * MIN,
    });
  });

  it("says how many fixes came with the seed, before the demo started", () => {
    const d = seeded();
    const live = withCase(d, "CR-24790", {
      stage: "fixed",
      fixedAt: NOW + 10 * MIN,
    });
    expect(fixTimes(live)).toMatchObject({ count: 3, seeded: 2 });
  });

  it("has nothing to say before the first fix", () => {
    const d = seeded();
    const cases = Object.fromEntries(
      Object.entries(d.cases).filter(([, c]) => c.stage !== "fixed"),
    );
    expect(fixTimes({ ...d, cases })).toEqual({ count: 0, seeded: 0 });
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
      seeded: 3,
    });
  });

  it("counts a case that joined an approved incident as approved", () => {
    const d = withCase(seeded(), "CR-24811", {
      stage: "with_owner",
      actions: [{ kind: "covered", by: "layla", at: NOW }],
    });
    expect(approvalAudit(d)).toEqual({
      sent: 4,
      approved: 4,
      without: 0,
      seeded: 3,
    });
  });

  it("would show a case that reached an owner without one", () => {
    const d = withCase(seeded(), "CR-24811", { stage: "with_owner" });
    expect(approvalAudit(d)).toEqual({
      sent: 4,
      approved: 3,
      without: 1,
      seeded: 3,
    });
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
    expect(s.updates).toBe(esimAwaitingSnapshot.counters.notificationsSent);
    expect(s.contacts).toBe(esimAwaitingSnapshot.counters.inboundContacts);
    expect(s.approved).toEqual({ count: 0, customers: 0 });
  });

  it("counts the incidents Sentinel lists, as its own page does, by the status its page shows", () => {
    // The payment incident is fixed; the eSIM one waits for a person, so it's still open.
    const awaiting = sentinelSummary(esimAwaitingSnapshot);
    expect(awaiting.incidents).toBe(2);
    expect(awaiting.statuses).toEqual({ open: 1, fixing: 0, fixed: 1 });
    const running = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimRunning],
    });
    expect(running.statuses).toEqual({ open: 0, fixing: 1, fixed: 0 });
    // Every fix out, some lines with a person: the backend says mitigating, the page says Fixed.
    const full = sentinelSummary(fullDemoSnapshot);
    expect(full.incidents).toBe(3);
    expect(full.statuses).toEqual({ open: 0, fixing: 0, fixed: 3 });
  });

  it("keeps a lone incident's status as Sentinel's chip shows it, with the lines left to a person", () => {
    const done = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimDone],
    });
    expect(done.only).toEqual({
      status: esimDone.status,
      remediation: esimDone.remediation,
    });
    expect(sentinelSummary(fullDemoSnapshot).only).toBeUndefined();
  });

  it("names the open incident's owner even when a resolved one is newer", () => {
    const snapshot: SentinelSnapshot = {
      ...esimAwaitingSnapshot,
      incidents: [
        { ...paymentIncident, openedAt: esimIncident.openedAt + 60_000 },
        esimIncident,
      ],
    };
    expect(sentinelSummary(snapshot).lead).toMatchObject({
      owner: "aggregator",
      ownerAggregatorId: esimIncident.ownerAggregatorId,
    });
  });

  it("lists each owner of the open incidents once, with how many it owns", () => {
    const silentOpen = {
      ...esimIncident,
      id: "inc_9",
      owner: "soob" as const,
      ownerAggregatorId: undefined,
    };
    const s = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimIncident, silentOpen, paymentIncident],
    });
    expect(s.owners).toEqual([
      {
        owner: "aggregator",
        aggregatorId: esimIncident.ownerAggregatorId,
        count: 1,
      },
      { owner: "soob", aggregatorId: undefined, count: 1 },
    ]);
  });

  it("leaves out the owner of an incident the lane already calls Fixed", () => {
    // eSIM: every fix out, three lines with a person (Fixed · 3 with a person). Rawabi: open.
    const s = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimDone, silentIncident],
    });
    expect(s.statuses).toEqual({ open: 1, fixing: 0, fixed: 1 });
    expect(s.owners).toEqual([
      { owner: "aggregator", aggregatorId: "rawabi", count: 1 },
    ]);
  });

  it("remembers a big fix a person approved, after it starts running", () => {
    const running = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimRunning, paymentIncident],
    });
    expect(running.approved).toEqual({
      count: 1,
      customers: esimRunning.blastRadius,
    });
    const done = sentinelSummary({
      ...esimAwaitingSnapshot,
      incidents: [esimDone, paymentIncident],
    });
    expect(done.approved.count).toBe(1);
    // The payment fix ran on its own: no person needed, so it isn't counted.
    expect(sentinelSummary(esimAwaitingSnapshot).approved.count).toBe(0);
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
  });
});

describe("laneStatus", () => {
  it("reads each incident as Sentinel's own page does", () => {
    expect(laneStatus(esimIncident)).toBe("open");
    expect(laneStatus(esimRunning)).toBe("fixing");
    // Every fix out, a few lines with a person: the backend says mitigating, the page says Fixed.
    expect(laneStatus(esimDone)).toBe("fixed");
    expect(laneStatus(paymentIncident)).toBe("fixed");
  });
});

describe("dayPart", () => {
  it("splits the day into morning, afternoon and evening", () => {
    // Riyadh hours (UTC+3), so the greeting follows Riyadh, not the laptop.
    const at = (h: number) => Date.UTC(2026, 11, 7, h - 3, 0);
    expect(dayPart(at(6))).toBe("morning");
    expect(dayPart(at(13))).toBe("afternoon");
    expect(dayPart(at(19))).toBe("evening");
    expect(dayPart(at(2))).toBe("evening");
  });
});

describe("stageTrends", () => {
  it("gives each relay stage six seeded days, then the live figure the stage shows today", () => {
    const d = seeded();
    const stats = overviewStats(d, NOW);
    const agents = agentStats(d, NOW);
    const told = customersUpdated(d, NOW);
    const trends = stageTrends(stats, agents, told);
    expect(trends.report).toEqual([
      ...stageHistory.report,
      agents.l0.handedOver,
    ]);
    expect(trends.diagnose).toEqual([
      ...stageHistory.diagnose,
      agents.l1.verdicts,
    ]);
    expect(trends.approve).toEqual([...stageHistory.approve, stats.review]);
    expect(trends.fix).toEqual([...stageHistory.fix, stats.fixed24h]);
    expect(trends.tell).toEqual([...stageHistory.tell, told.customers]);
  });
});
