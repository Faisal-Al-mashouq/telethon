// Read-side rules for the overview. Pure; the screen calls them with the store's data.

import { confidenceLevel } from "@/components/domain/ConfidenceMeter";
import { aggregatorIds } from "@/data/fixtures";
import {
  lastSevenDays,
  stageHistory,
  type StageKey,
} from "@/data/overviewHistory";
import {
  aggregatorCaseClosed,
  reviewQueue,
  scorecard,
  stageAt,
  type QueueEntry,
} from "@/data/selectors";
import { riyadhHour } from "@/lib/format";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { scenarios } from "@/data/scenarios";
import { incidentRows, type IncidentRow } from "@/features/incidents/select";
import { sortIncidents } from "@/features/sentinel/select";
import type {
  IncidentStatus,
  Remediation,
  SentinelOwner,
  SentinelSnapshot,
} from "@/features/sentinel/types";
import { slaRisk } from "@/lib/sla";

const DAY = 24 * 60 * 60_000;

/** Where a case's fault sits. Customer: L1 traced it to a setting on the customer's side. */
export type OwnerBucket = "soob" | "aggregator" | "customer" | "unknown";
export const ownerOrder: OwnerBucket[] = [
  "soob",
  "aggregator",
  "customer",
  "unknown",
];

export interface OwnerShare {
  owner: OwnerBucket;
  count: number;
  /** For the aggregator share: each aggregator's part, largest first. */
  aggregators?: { id: string; count: number }[];
}

const within24h = (at: number | undefined, now: number) =>
  at !== undefined && at <= now && now - at < DAY;

/** The four headline numbers, plus the overdue counts beside them. */
export function overviewStats(d: DemoData, now: number) {
  const waiting = reviewQueue(d, now).filter((e) => e.stage === "review");
  const cases = Object.values(d.cases);
  const stages = cases.map((c) => stageAt(c, now));
  return {
    review: waiting.length,
    overdue: waiting.filter((e) => e.slaDueAt <= now).length,
    investigating: stages.filter((s) => s === "investigating").length,
    withOwner: stages.filter((s) => s === "with_owner").length,
    ownerOverdue: Object.values(d.aggregatorCases).filter(
      (a) => !aggregatorCaseClosed(a) && a.slaDueAt <= now,
    ).length,
    fixed24h: cases.filter(
      (c) => stageAt(c, now) === "fixed" && within24h(c.fixedAt, now),
    ).length,
  };
}

/** Cases and incidents L1 has finished and a reviewer hasn't, least time left first. */
export function needsReview(d: DemoData, now: number, limit = 5): QueueEntry[] {
  return reviewQueue(d, now)
    .filter((e) => e.stage === "review")
    .slice(0, limit);
}

/** Incidents still on the relay, most at risk first. */
export function openIncidents(d: DemoData, now: number): IncidentRow[] {
  return incidentRows(d, now).filter(
    (r) => r.stage !== "fixed" && r.stage !== "rejected",
  );
}

/**
 * Open cases by owner: the owner a reviewer approved, or L1's call while the case waits for
 * review. Cases L1 is still investigating have no owner yet and are left out.
 */
export function ownerSplit(d: DemoData, now: number): OwnerShare[] {
  const open = Object.values(d.cases).filter((c) =>
    ["review", "with_owner"].includes(stageAt(c, now)),
  );
  const ownerOf = (c: Case): OwnerBucket => c.verdict.owner;
  return ownerOrder.map((owner) => {
    const mine = open.filter((c) => ownerOf(c) === owner);
    if (owner !== "aggregator") return { owner, count: mine.length };
    const byAggregator = aggregatorIds
      .map((id) => ({
        id,
        count: mine.filter((c) => c.verdict.aggregatorId === id).length,
      }))
      .filter((a) => a.count > 0)
      .sort((a, b) => b.count - a.count);
    return { owner, count: mine.length, aggregators: byAggregator };
  });
}

/** What L0 and L1 did in the last 24 hours, with their 30-day track record. */
export function agentStats(d: DemoData, now: number) {
  const today = Object.values(d.cases).filter((c) =>
    within24h(c.openedAt, now),
  );
  const decided = today.filter((c) => stageAt(c, now) !== "investigating");
  const score = scorecard(d, now);
  const evidence = (c: Case) => {
    const e = scenarios[c.scenarioId]?.evidence;
    return Boolean(e && (e.trace.length > 0 || e.logs.length > 0));
  };
  return {
    l0: { handedOver: today.length, containment: score.l0Containment },
    l1: {
      verdicts: decided.length,
      /** Verdicts with a trace or logs a reviewer can open. */
      withEvidence: decided.filter(evidence).length,
      /** Under 60%: the review screen flags these as leads, not answers. */
      low: decided.filter(
        (c) => confidenceLevel(c.verdict.confidence) === "low",
      ).length,
      avgConfidence: decided.length
        ? decided.reduce((t, c) => t + c.verdict.confidence, 0) / decided.length
        : undefined,
      accuracy: score.l1Accuracy,
    },
  };
}

/** For the greeting, on Riyadh's clock. */
export function dayPart(at: number): "morning" | "afternoon" | "evening" {
  const hour = riyadhHour(at);
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

export type OverviewStats = ReturnType<typeof overviewStats>;
export type AgentStats = ReturnType<typeof agentStats>;

export type SlaBand = "onTrack" | "atRisk" | "past";
export const slaBands: SlaBand[] = ["onTrack", "atRisk", "past"];

export interface SlaLane {
  /** Review: Soob's own SLA to route a case. Owners: each aggregator's SLA to fix it. */
  lane: "review" | "owners";
  counts: Record<SlaBand, number>;
  total: number;
}

/** The SLA timers' own bands, folded to three: over, under two hours left, or fine. */
const bandOf = (dueAt: number, now: number): SlaBand => {
  const risk = slaRisk(dueAt, now);
  if (risk === "breached") return "past";
  return risk === "ok" ? "onTrack" : "atRisk";
};

function lane(name: SlaLane["lane"], dues: number[], now: number): SlaLane {
  const counts: Record<SlaBand, number> = { onTrack: 0, atRisk: 0, past: 0 };
  for (const due of dues) counts[bandOf(due, now)] += 1;
  return { lane: name, counts, total: dues.length };
}

/**
 * Open work that has an SLA clock running: the review queue (one item per case or incident, as
 * the tile counts it) and the aggregator cases not yet fixed.
 */
export function slaHealth(d: DemoData, now: number): SlaLane[] {
  const review = reviewQueue(d, now)
    .filter((e) => e.stage === "review")
    .map((e) => e.slaDueAt);
  const owners = Object.values(d.aggregatorCases)
    .filter((a) => !aggregatorCaseClosed(a))
    .map((a) => a.slaDueAt);
  return [lane("review", review, now), lane("owners", owners, now)];
}

/**
 * Customers who got an update in the last 24 hours, once each, and the updates by kind. A
 * customer told on approval and again on fix counts once in `customers` and twice in `updates`,
 * so the split (`ack` + `fixed`) adds up to `updates`, never to `customers`.
 */
export function customersUpdated(d: DemoData, now: number) {
  const recent = d.notifications.filter((n) => within24h(n.at, now));
  return {
    customers: new Set(recent.map((n) => n.customerId)).size,
    updates: recent.length,
    ack: recent.filter((n) => n.kind === "ack").length,
    fixed: recent.filter((n) => n.kind === "fixed").length,
  };
}

/**
 * Each relay stage's last seven days: six seeded days, then the live figure the stage leads
 * with today, so the line always ends on the number beside it.
 */
export function stageTrends(
  stats: OverviewStats,
  agents: AgentStats,
  told: ReturnType<typeof customersUpdated>,
): Record<StageKey, number[]> {
  return {
    report: lastSevenDays(stageHistory.report, agents.l0.handedOver),
    diagnose: lastSevenDays(stageHistory.diagnose, agents.l1.verdicts),
    approve: lastSevenDays(stageHistory.approve, stats.review),
    fix: lastSevenDays(stageHistory.fix, stats.fixed24h),
    tell: lastSevenDays(stageHistory.tell, told.customers),
  };
}

/**
 * How long every fix on record took, from the case opening to the owner's fix. Leads with the
 * longest, because a median of two isn't a statistic; `count` says how many there are and
 * `seeded` how many of them came with the seed, fixed before the demo started.
 */
export function fixTimes(
  d: DemoData,
):
  | { count: 0; seeded: 0 }
  | { count: number; seeded: number; longestMs: number; medianMs: number } {
  const fixed = Object.values(d.cases).filter(
    (c) => c.stage === "fixed" && c.fixedAt !== undefined,
  );
  const spans = fixed
    .map((c) => (c.fixedAt as number) - c.openedAt)
    .sort((a, b) => a - b);
  if (spans.length === 0) return { count: 0, seeded: 0 };
  const seeded = fixed.filter(
    (c) => (c.fixedAt as number) < d.demoStartedAt,
  ).length;
  const mid = Math.floor(spans.length / 2);
  const medianMs =
    spans.length % 2 ? spans[mid] : (spans[mid - 1] + spans[mid]) / 2;
  return { count: spans.length, seeded, longestMs: spans.at(-1)!, medianMs };
}

/**
 * Every case that left Soob for its owner, and how many carry a person's approval: approved
 * directly, or covered by an approved incident. `without` should always read zero.
 */
export function approvalAudit(d: DemoData) {
  const sent = Object.values(d.cases).filter(
    (c) => c.stage === "with_owner" || c.stage === "fixed",
  );
  const approval = (c: Case) =>
    c.actions.find((a) => a.kind === "approved" || a.kind === "covered");
  const approved = sent.filter(approval);
  return {
    sent: sent.length,
    approved: approved.length,
    without: sent.length - approved.length,
    /** Approved before the demo started: they came with the seed. */
    seeded: approved.filter((c) => approval(c)!.at < d.demoStartedAt).length,
  };
}

export interface SentinelSummary {
  /** Nothing caught yet: no incident and no pre-case. */
  idle: boolean;
  subscribers: number;
  /** Incidents Sentinel lists, as the "N incidents" on its own page. */
  incidents: number;
  /**
   * The incidents by the status Sentinel's page shows (`IncidentStatusChip`): an incident whose
   * fixes are all out reads Fixed, even while the backend keeps it mitigating for the lines
   * handed to a person.
   */
  statuses: Record<LaneIncidentStatus, number>;
  /** The only incident, so the lane can word it exactly as its chip on Sentinel's page. */
  only?: { status: IncidentStatus; remediation: Remediation };
  affected: number;
  detectionP50Ms?: number;
  /** The incident Sentinel's own page leads with: open first, then newest. */
  lead?: {
    owner: SentinelOwner;
    ownerAggregatorId?: string;
    confidence: number;
  };
  /**
   * Who owns the incidents the lane doesn't call Fixed, once each, in the order first seen.
   */
  owners: { owner: SentinelOwner; aggregatorId?: string; count: number }[];
  /** Fixes held for a person (over the 200 cap, or on a partner's systems). */
  awaiting: { count: number; customers: number };
  /** Fixes that needed a person, and got one: approved and running or done. */
  approved: { count: number; customers: number };
  /** Lines Sentinel couldn't close, handed to a person. */
  toPerson: number;
  fixing: number;
  verified: number;
  /** Updates Sentinel sent customers without being asked: one per closed pre-case. */
  updates: number;
  /** Calls and chats from affected customers. */
  contacts: number;
}

export type LaneIncidentStatus = "open" | "fixing" | "fixed";

/**
 * An incident's status as Sentinel's page shows it (`IncidentStatusChip`): one whose fixes are
 * all out reads Fixed, even while the backend keeps it mitigating for the lines with a person.
 */
export function laneStatus(
  i: Pick<SentinelSnapshot["incidents"][number], "status" | "remediation">,
): LaneIncidentStatus {
  if (i.status === "resolved") return "fixed";
  if (i.status === "mitigating")
    return i.remediation.state === "done" ? "fixed" : "fixing";
  return "open";
}

/**
 * What the Overview knows about Sentinel. Undefined in local mode, where Sentinel can't run;
 * pending until its first answer; lost after a few missed polls.
 */
export type SentinelView =
  | { status: "pending" }
  | { status: "live"; summary: SentinelSummary }
  | { status: "lost" };

/**
 * Sentinel's snapshot folded onto the relay's stages. Its own lane: never added to the cases.
 * The incidents, their statuses, `awaiting`, `approved`, `fixing` and `owners` come from the
 * snapshot's incidents, as on Sentinel's own page; the rest come from its counters.
 */
export function sentinelSummary(s: SentinelSnapshot): SentinelSummary {
  const sum = (list: typeof s.incidents) =>
    list.reduce((t, i) => t + i.blastRadius, 0);
  const waiting = s.incidents.filter(
    (i) => i.remediation.state === "awaiting_approval",
  );
  const approved = s.incidents.filter(
    (i) =>
      i.remediation.needsApproval &&
      i.remediation.approval !== undefined &&
      (i.remediation.state === "running" || i.remediation.state === "done"),
  );
  const lead = sortIncidents(s.incidents)[0];
  const owners: SentinelSummary["owners"] = [];
  for (const i of s.incidents) {
    if (laneStatus(i) === "fixed") continue;
    const same = owners.find(
      (o) => o.owner === i.owner && o.aggregatorId === i.ownerAggregatorId,
    );
    if (same) same.count += 1;
    else
      owners.push({
        owner: i.owner,
        aggregatorId: i.ownerAggregatorId,
        count: 1,
      });
  }
  const statuses: Record<LaneIncidentStatus, number> = {
    open: 0,
    fixing: 0,
    fixed: 0,
  };
  for (const i of s.incidents) statuses[laneStatus(i)] += 1;
  const [only] = s.incidents.length === 1 ? s.incidents : [];
  return {
    idle: s.incidents.length === 0 && s.counters.precasesTotal === 0,
    subscribers: s.live.subscribers,
    incidents: s.incidents.length,
    statuses,
    only: only && { status: only.status, remediation: only.remediation },
    affected: s.metrics.affectedCustomers,
    detectionP50Ms: s.metrics.detectionP50Ms ?? undefined,
    lead: lead && {
      owner: lead.owner,
      ownerAggregatorId: lead.ownerAggregatorId,
      confidence: lead.confidence,
    },
    owners,
    awaiting: { count: waiting.length, customers: sum(waiting) },
    approved: { count: approved.length, customers: sum(approved) },
    toPerson: s.humanQueue.length,
    fixing: s.incidents
      .filter((i) => i.remediation.state === "running")
      .reduce((t, i) => t + i.remediation.pending + i.remediation.verifying, 0),
    verified: s.counters.verified,
    updates: s.counters.notificationsSent,
    contacts: s.counters.inboundContacts,
  };
}
