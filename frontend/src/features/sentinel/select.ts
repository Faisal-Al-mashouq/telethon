import type {
  Remediation,
  RuleId,
  SentinelIncident,
  SentinelSnapshot,
} from "./types";

const isActive = (i: SentinelIncident) => i.status !== "resolved";
const newestFirst = (a: SentinelIncident, b: SentinelIncident) =>
  b.openedAt - a.openedAt;

/**
 * The incident the detail column shows: the clicked one while it exists, else the newest open or
 * fixing one, else the newest of any status (a fixed incident stays on screen), else none.
 */
export function selectedIncident(
  snapshot: SentinelSnapshot | undefined,
  id: string | undefined,
): SentinelIncident | undefined {
  const incidents = snapshot?.incidents ?? [];
  const clicked = id ? incidents.find((i) => i.id === id) : undefined;
  if (clicked) return clicked;
  return sortIncidents(incidents)[0];
}

/** Open and fixing incidents first, newest first within each group. */
export function sortIncidents(
  incidents: readonly SentinelIncident[],
): SentinelIncident[] {
  return [...incidents].sort(
    (a, b) => Number(isActive(b)) - Number(isActive(a)) || newestFirst(a, b),
  );
}

export interface Progress {
  total: number;
  /** Verified plus escalated: everyone Sentinel has finished with. */
  done: number;
  verified: number;
  verifying: number;
  escalated: number;
  pending: number;
  /** Approved, or the automatic delay has passed. */
  started: boolean;
}

export function progress(r: Remediation): Progress {
  return {
    total: r.total,
    done: r.verified + r.escalated,
    verified: r.verified,
    verifying: r.verifying,
    escalated: r.escalated,
    pending: r.pending,
    started: r.startedAt != null,
  };
}

/** Incidents in `next` that `prev` didn't have, newest first. */
export function newIncidentIds(
  prev: SentinelSnapshot | undefined,
  next: SentinelSnapshot,
): string[] {
  if (!prev) return [];
  const seen = new Set(prev.incidents.map((i) => i.id));
  return next.incidents
    .filter((i) => !seen.has(i.id))
    .sort(newestFirst)
    .map((i) => i.id);
}

/** Incidents whose remediation reached `done` between the two snapshots. */
export function finishedRemediations(
  prev: SentinelSnapshot | undefined,
  next: SentinelSnapshot,
): string[] {
  if (!prev) return [];
  const before = new Map(
    prev.incidents.map((i) => [i.id, i.remediation.state]),
  );
  return next.incidents
    .filter(
      (i) =>
        i.remediation.state === "done" &&
        before.has(i.id) &&
        before.get(i.id) !== "done",
    )
    .map((i) => i.id);
}

export function ruleLabelKey(ruleId: RuleId) {
  return `rule.${ruleId}` as const;
}
