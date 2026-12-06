// Read-side rules over DemoData. Pure; screens call these through hooks.

import { aggregatorHistory, aggregatorIds, aiHistory } from "./fixtures";
import { investigationSeconds, scenarios } from "./scenarios";
import type { DemoData } from "./state";
import type { AggregatorCase, Case, CaseStage, ScenarioId } from "./types";

const SEC = 1000;

/** A case's stage at `now`: `investigating` becomes `review` once L1's steps finish. */
export function stageAt(c: Case, now: number): CaseStage {
  if (c.stage !== "investigating") return c.stage;
  const doneAt =
    c.investigationStartedAt + investigationSeconds(c.scenarioId) * SEC;
  return now >= doneAt ? "review" : "investigating";
}

/** How many L1 steps have completed at `now`. */
export function investigationProgress(c: Case, now: number) {
  const steps = scenarios[c.scenarioId].investigation;
  const elapsed = (now - c.investigationStartedAt) / SEC;
  const completed = steps.filter((s) => elapsed >= s.at).length;
  return { steps, completed, finished: completed >= steps.length, elapsed };
}

/** The case and every case grouped with it into an incident, first report first. */
export function caseGroup(d: DemoData, c: Case): Case[] {
  if (!c.incidentId) return [c];
  const incident = d.incidents[c.incidentId];
  return incident
    ? incident.caseIds.map((id) => d.cases[id]).filter(Boolean)
    : [c];
}

export interface QueueEntry {
  kind: "case" | "incident";
  /** The case the console opens: the first report of an incident. */
  leadCaseId: string;
  incidentId?: string;
  scenarioId: ScenarioId;
  customerCount: number;
  stage: CaseStage;
  slaDueAt: number;
  openedAt: number;
}

/** Cases and incidents waiting on L1 or L2, least SLA time left first. */
export function reviewQueue(d: DemoData, now: number): QueueEntry[] {
  const entries: QueueEntry[] = [];
  const seen = new Set<string>();
  for (const c of Object.values(d.cases)) {
    if (c.incidentId) {
      if (seen.has(c.incidentId)) continue;
      seen.add(c.incidentId);
    }
    const group = caseGroup(d, c);
    const open = group.filter((x) =>
      ["investigating", "review"].includes(stageAt(x, now)),
    );
    if (open.length === 0) continue;
    const lead = group[0];
    entries.push({
      kind: c.incidentId ? "incident" : "case",
      leadCaseId: lead.id,
      incidentId: c.incidentId,
      scenarioId: lead.scenarioId,
      customerCount: group.length,
      stage:
        open.some((x) => stageAt(x, now) === "investigating") &&
        stageAt(lead, now) === "investigating"
          ? "investigating"
          : "review",
      slaDueAt: Math.min(...open.map((x) => x.slaDueAt)),
      openedAt: lead.openedAt,
    });
  }
  return entries.sort((a, b) => a.slaDueAt - b.slaDueAt);
}

/** Recently decided cases (approved, rejected, fixed), newest decision first. */
export function decidedQueue(d: DemoData): QueueEntry[] {
  const entries: QueueEntry[] = [];
  const seen = new Set<string>();
  for (const c of Object.values(d.cases)) {
    if (!["with_owner", "fixed", "rejected"].includes(c.stage)) continue;
    if (c.incidentId) {
      if (seen.has(c.incidentId)) continue;
      seen.add(c.incidentId);
    }
    const group = caseGroup(d, c);
    const lead = group[0];
    entries.push({
      kind: c.incidentId ? "incident" : "case",
      leadCaseId: lead.id,
      incidentId: c.incidentId,
      scenarioId: lead.scenarioId,
      customerCount: group.length,
      stage: lead.stage,
      slaDueAt: lead.slaDueAt,
      openedAt: lead.openedAt,
    });
  }
  const decidedAt = (e: QueueEntry) =>
    d.cases[e.leadCaseId].actions.at(-1)?.at ?? e.openedAt;
  return entries.sort((a, b) => decidedAt(b) - decidedAt(a));
}

/** The four steps a customer sees. */
export type TrackerStatus =
  "received" | "diagnosing" | "with_provider" | "fixed";

export function customerStatus(c: Case, now: number): TrackerStatus {
  const stage = stageAt(c, now);
  if (stage === "fixed") return "fixed";
  if (stage === "with_owner") return "with_provider";
  if (stage === "investigating" && now - c.openedAt < 3 * SEC)
    return "received";
  return "diagnosing";
}

export function aggregatorCaseList(
  d: DemoData,
  aggregatorId: string,
): AggregatorCase[] {
  return Object.values(d.aggregatorCases)
    .filter((a) => a.aggregatorId === aggregatorId)
    .sort((a, b) => {
      if ((a.status === "fixed") !== (b.status === "fixed"))
        return a.status === "fixed" ? 1 : -1;
      return a.status === "fixed"
        ? b.sentAt - a.sentAt
        : a.slaDueAt - b.slaDueAt;
    });
}

export interface AggregatorScore {
  aggregatorId: string;
  openCases: number;
  avgFixMinutes: number;
  slaBreaches: number;
  repeatIssues: number;
  closedCases: number;
}

/** Thirty-day history plus today's live cases. */
export function scorecard(d: DemoData, now: number) {
  const rows: AggregatorScore[] = aggregatorIds.map((id) => {
    const history = aggregatorHistory[id];
    const live = Object.values(d.aggregatorCases).filter(
      (a) => a.aggregatorId === id,
    );
    const fixed = live.filter((a) => a.stoppedAt !== undefined);
    const fixMinutes = fixed.reduce(
      (t, a) => t + (a.stoppedAt! - a.sentAt) / 60_000,
      0,
    );
    const breaches = live.filter(
      (a) => (a.stoppedAt ?? now) > a.slaDueAt,
    ).length;
    const closedCases = history.closedCases + fixed.length;
    return {
      aggregatorId: id,
      openCases: live.filter((a) => a.status !== "fixed").length,
      avgFixMinutes: (history.totalFixMinutes + fixMinutes) / closedCases,
      slaBreaches: history.slaBreaches + breaches,
      repeatIssues: history.repeatIssues,
      closedCases,
    };
  });

  const decided = Object.values(d.cases).filter((c) =>
    c.actions.some((a) => a.kind === "approved" || a.kind === "rejected"),
  );
  const kept = decided.filter(
    (c) => !c.verdictEditedBy && c.stage !== "rejected",
  );
  const l1Accuracy =
    (aiHistory.l1VerdictsKept + kept.length) /
    (aiHistory.l1Verdicts + decided.length);
  const escalations = Object.keys(d.cases).length;
  const l0Containment =
    aiHistory.l0Resolved / (aiHistory.l0Conversations + escalations - 10);

  return {
    rows,
    l0Containment,
    l1Accuracy,
    l1Verdicts: aiHistory.l1Verdicts + decided.length,
    l0Conversations: aiHistory.l0Conversations + escalations - 10,
  };
}

/** True once a named person has revealed this case's personal data. */
export function revealedBy(c: Case): string | undefined {
  return c.actions.find((a) => a.kind === "revealed")?.by;
}
