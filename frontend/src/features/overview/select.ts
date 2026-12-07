// Read-side rules for the overview. Pure; the screen calls them with the store's data.

import { aggregatorIds } from "@/data/fixtures";
import {
  reviewQueue,
  scorecard,
  stageAt,
  type QueueEntry,
} from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { incidentRows, type IncidentRow } from "@/features/incidents/select";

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
      (a) => a.status !== "fixed" && a.slaDueAt <= now,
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
