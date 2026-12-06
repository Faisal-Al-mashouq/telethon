export type SlaRisk = "breached" | "critical" | "warning" | "ok";

const MIN = 60_000;

/** Risk bands by time left: breached, under 30 minutes, under 2 hours, otherwise fine. */
export function slaRisk(dueAt: number, now: number): SlaRisk {
  const left = dueAt - now;
  if (left <= 0) return "breached";
  if (left <= 30 * MIN) return "critical";
  if (left <= 120 * MIN) return "warning";
  return "ok";
}

/** Least time left first. Returns a new array. */
export function sortBySlaRisk<T extends { slaDueAt: number }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => a.slaDueAt - b.slaDueAt);
}
