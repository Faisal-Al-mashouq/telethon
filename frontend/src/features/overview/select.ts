// Read-side rules for the overview. Pure; the screen calls them with the store's data.

import { aggregatorIds } from "@/data/fixtures";
import {
  aggregatorCaseClosed,
  reviewQueue,
  scorecard,
  stageAt,
  type QueueEntry,
} from "@/data/selectors";
import type { DemoData } from "@/data/state";
import { l0ResolvedLast24h } from "@/data/overviewHistory";
import type { Case } from "@/data/types";
import { incidentRows, type IncidentRow } from "@/features/incidents/select";
import type {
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
  return {
    l0: { handedOver: today.length, containment: score.l0Containment },
    l1: {
      verdicts: decided.length,
      avgConfidence: decided.length
        ? decided.reduce((t, c) => t + c.verdict.confidence, 0) / decided.length
        : undefined,
      accuracy: score.l1Accuracy,
    },
  };
}

/** For the greeting, in the reviewer's own time zone. */
export function dayPart(at: number): "morning" | "afternoon" | "evening" {
  const hour = new Date(at).getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

export type OverviewStats = ReturnType<typeof overviewStats>;
export type AgentStats = ReturnType<typeof agentStats>;

/** The relay's levels: L0 talks, L1 investigates, L2 is the person reviewing, then the owner. */
export type RelayStage = "l0" | "l1" | "l2" | "owner";

/**
 * How far the last 24 hours got down the relay. Built from the same cohort as `agentStats`, so
 * L1 here is L0's hand-overs and L2 is L1's verdicts. `l0Resolved` is the mock count L0 closed
 * on its own; everything after it comes from the live cases.
 */
export function relayFunnel(
  d: DemoData,
  now: number,
  l0Resolved: number = l0ResolvedLast24h,
): { stage: RelayStage; count: number }[] {
  const stages = Object.values(d.cases)
    .filter((c) => within24h(c.openedAt, now))
    .map((c) => stageAt(c, now));
  const handed = stages.length;
  return [
    { stage: "l0", count: l0Resolved + handed },
    { stage: "l1", count: handed },
    { stage: "l2", count: stages.filter((s) => s !== "investigating").length },
    {
      stage: "owner",
      count: stages.filter((s) => s === "with_owner" || s === "fixed").length,
    },
  ];
}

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

/** Customers who got an update in the last 24 hours, once each, and the messages by kind. */
export function customersUpdated(d: DemoData, now: number) {
  const recent = d.notifications.filter((n) => within24h(n.at, now));
  return {
    customers: new Set(recent.map((n) => n.customerId)).size,
    ack: recent.filter((n) => n.kind === "ack").length,
    fixed: recent.filter((n) => n.kind === "fixed").length,
  };
}

/**
 * How long every fix in this demo took, from the case opening to the owner's fix. Leads with the
 * longest, because a median of two isn't a statistic; `count` says how many there are.
 */
export function fixTimes(
  d: DemoData,
): { count: 0 } | { count: number; longestMs: number; medianMs: number } {
  const spans = Object.values(d.cases)
    .filter((c) => c.stage === "fixed" && c.fixedAt !== undefined)
    .map((c) => (c.fixedAt as number) - c.openedAt)
    .sort((a, b) => a - b);
  if (spans.length === 0) return { count: 0 };
  const mid = Math.floor(spans.length / 2);
  const medianMs =
    spans.length % 2 ? spans[mid] : (spans[mid - 1] + spans[mid]) / 2;
  return { count: spans.length, longestMs: spans.at(-1)!, medianMs };
}

/**
 * Every case that left Soob for its owner, and how many carry a person's approval: approved
 * directly, or covered by an approved incident. `without` should always read zero.
 */
export function approvalAudit(d: DemoData) {
  const sent = Object.values(d.cases).filter(
    (c) => c.stage === "with_owner" || c.stage === "fixed",
  );
  const approved = sent.filter((c) =>
    c.actions.some((a) => a.kind === "approved" || a.kind === "covered"),
  ).length;
  return { sent: sent.length, approved, without: sent.length - approved };
}

export interface SentinelSummary {
  /** Nothing caught yet: no incident and no pre-case. */
  idle: boolean;
  subscribers: number;
  incidents: number;
  affected: number;
  detectionP50Ms?: number;
  /** The newest incident: who Sentinel says owns it, and how sure it is. */
  lead?: {
    owner: SentinelOwner;
    ownerAggregatorId?: string;
    confidence: number;
  };
  /** Fixes held for a person (over the 200 cap, or on a partner's systems). */
  awaiting: { count: number; customers: number };
  /** Lines Sentinel couldn't close, handed to a person. */
  toPerson: number;
  fixing: number;
  verified: number;
  told: number;
  called: number;
}

/** Sentinel's snapshot folded onto the relay's stages. Its own lane: never added to the cases. */
export function sentinelSummary(s: SentinelSnapshot): SentinelSummary {
  const waiting = s.incidents.filter(
    (i) => i.remediation.state === "awaiting_approval",
  );
  const lead = s.incidents[0];
  return {
    idle: s.incidents.length === 0 && s.counters.precasesTotal === 0,
    subscribers: s.live.subscribers,
    incidents: s.incidents.length,
    affected: s.metrics.affectedCustomers,
    detectionP50Ms: s.metrics.detectionP50Ms ?? undefined,
    lead: lead && {
      owner: lead.owner,
      ownerAggregatorId: lead.ownerAggregatorId,
      confidence: lead.confidence,
    },
    awaiting: {
      count: waiting.length,
      customers: waiting.reduce((t, i) => t + i.blastRadius, 0),
    },
    toPerson: s.humanQueue.length,
    fixing: s.incidents
      .filter((i) => i.remediation.state === "running")
      .reduce((t, i) => t + i.remediation.pending + i.remediation.verifying, 0),
    verified: s.counters.verified,
    told: s.counters.notificationsSent,
    called: s.counters.inboundContacts,
  };
}
