// Read-side rules for the incident view. Pure; the screens call them with the store's data.

import { stageAt } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type {
  AggregatorCase,
  Case,
  CaseStage,
  Incident,
  Locale,
  ScenarioId,
  TimelineEvent,
  TimelineKind,
} from "@/data/types";

export type UpdateStatus = "pending" | "ack" | "fixed";
export type StepKind = TimelineKind | "rejected";

export interface TimelineStep {
  kind: StepKind;
  /** Set once it happened; undefined means it is still to come. */
  done?: Omit<TimelineEvent, "kind">;
  /** The reviewer's reason, on a rejection. */
  note?: string;
}

export interface IncidentRow {
  incident: Incident;
  lead: Case;
  stage: CaseStage;
  customerCount: number;
  /** Earliest L2 review deadline among cases still waiting on L1 or L2. */
  reviewDueAt?: number;
  aggregatorCase?: AggregatorCase;
}

const OPEN: CaseStage[] = ["investigating", "review"];

/** The Soob team a Soob-owned fault goes to on approval (the console routes it the same way). */
export function soobTeam(scenarioId: ScenarioId): string {
  return scenarioId === 1 ? "payments" : "platform";
}

/** Every case in the incident, first report first. */
export function incidentCases(d: DemoData, incident: Incident): Case[] {
  return incident.caseIds.map((id) => d.cases[id]).filter(Boolean);
}

/** The furthest-behind stage among the incident's cases: one case in review keeps it in review. */
export function incidentStage(
  d: DemoData,
  incident: Incident,
  now: number,
): CaseStage {
  const stages = incidentCases(d, incident).map((c) => stageAt(c, now));
  if (stages.includes("review")) return "review";
  if (stages.includes("investigating")) return "investigating";
  if (stages.includes("with_owner")) return "with_owner";
  if (stages.includes("fixed")) return "fixed";
  return "rejected";
}

/** What a customer has been told so far: nothing, the cause (on approval), or the fix. */
export function updateStatus(d: DemoData, caseId: string): UpdateStatus {
  const sent = d.notifications.filter((n) => n.caseId === caseId);
  if (sent.some((n) => n.kind === "fixed")) return "fixed";
  if (sent.some((n) => n.kind === "ack")) return "ack";
  return "pending";
}

/** How many of the incident's customers read updates in each language. */
export function languageCounts(
  d: DemoData,
  incident: Incident,
): Record<Locale, number> {
  const counts: Record<Locale, number> = { en: 0, ar: 0 };
  for (const c of incidentCases(d, incident)) {
    const customer = d.customers[c.customerId];
    if (customer) counts[customer.language] += 1;
  }
  return counts;
}

/** Customers in the incident who were sent this kind of update. */
export function sentCount(
  d: DemoData,
  incident: Incident,
  kind: "ack" | "fixed",
): number {
  const ids = new Set(incident.caseIds);
  const cases = new Set(
    d.notifications
      .filter((n) => n.kind === kind && ids.has(n.caseId))
      .map((n) => n.caseId),
  );
  return cases.size;
}

function last(incident: Incident, kind: TimelineKind) {
  const event = incident.timeline.findLast((e) => e.kind === kind);
  if (!event) return undefined;
  const { at, by, actor, count, confidence } = event;
  return { at, by, actor, count, confidence };
}

/**
 * The incident's story in order. The five key events (first report, grouped, approved, sent,
 * fixed) always show, pending until they happen; the agent's pickup and the customer update
 * show once they happen. A rejection ends the story.
 */
export function timelineSteps(d: DemoData, incident: Incident): TimelineStep[] {
  const steps: TimelineStep[] = [
    { kind: "first_report", done: last(incident, "first_report") },
    { kind: "grouped", done: last(incident, "grouped") },
  ];
  const lead = d.cases[incident.caseIds[0]];
  const rejection =
    lead?.stage === "rejected"
      ? lead.actions.findLast((a) => a.kind === "rejected")
      : undefined;
  if (rejection) {
    steps.push({
      kind: "rejected",
      done: { at: rejection.at, by: rejection.by, actor: "human" },
      note: rejection.note,
    });
    return steps;
  }
  steps.push(
    { kind: "approved", done: last(incident, "approved") },
    { kind: "sent", done: last(incident, "sent") },
  );
  // The owner sent it back and no one has sent it again: the story waits on Soob's reviewer.
  const returned = last(incident, "returned");
  const sent = last(incident, "sent");
  if (returned && (!sent || returned.at >= sent.at)) {
    steps.push({
      kind: "returned",
      done: returned,
      note: lead?.actions.findLast((a) => a.kind === "returned")?.note,
    });
    return steps;
  }
  const acknowledged = last(incident, "acknowledged");
  if (acknowledged) steps.push({ kind: "acknowledged", done: acknowledged });
  steps.push({ kind: "fixed", done: last(incident, "fixed") });
  const notified = last(incident, "notified");
  if (notified) steps.push({ kind: "notified", done: notified });
  return steps;
}

function lastEventAt(incident: Incident) {
  return Math.max(incident.createdAt, ...incident.timeline.map((e) => e.at));
}

/** Open incidents first, least time left first; then closed ones, most recent first. */
export function incidentRows(d: DemoData, now: number): IncidentRow[] {
  const rows = Object.values(d.incidents).flatMap((incident): IncidentRow[] => {
    const cases = incidentCases(d, incident);
    const lead = cases[0];
    if (!lead) return [];
    const waiting = cases.filter((c) => OPEN.includes(stageAt(c, now)));
    return [
      {
        incident,
        lead,
        stage: incidentStage(d, incident, now),
        customerCount: cases.length,
        reviewDueAt: waiting.length
          ? Math.min(...waiting.map((c) => c.slaDueAt))
          : undefined,
        aggregatorCase: incident.aggregatorCaseId
          ? d.aggregatorCases[incident.aggregatorCaseId]
          : undefined,
      },
    ];
  });

  const isOpen = (r: IncidentRow) => !["fixed", "rejected"].includes(r.stage);
  const dueAt = (r: IncidentRow) =>
    r.reviewDueAt ?? r.aggregatorCase?.slaDueAt ?? Number.POSITIVE_INFINITY;
  return rows.sort((a, b) => {
    if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
    if (isOpen(a)) return dueAt(a) - dueAt(b);
    return lastEventAt(b.incident) - lastEventAt(a.incident);
  });
}
