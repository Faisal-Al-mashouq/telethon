// Mock history for the overview. Only the past lives here: today's numbers always come from
// the live demo, so a trend never disagrees with the figure beside it, and the screen marks
// anything taken from this file as sample data.

/**
 * Each relay stage's figure at the close of the six days before today, oldest first, at the
 * seeded demo's scale (about nine cases a day). Report, Diagnose, Fix and Tell are per day, like
 * the 24-hour figures they lead to; Approve is the review queue at close, like "waiting now".
 */
export const stageHistory = {
  report: [7, 11, 8, 12, 6, 10],
  diagnose: [7, 10, 8, 11, 6, 9],
  approve: [4, 7, 5, 8, 3, 5],
  fix: [2, 3, 1, 3, 2, 2],
  tell: [4, 5, 2, 5, 4, 4],
} as const satisfies Record<string, readonly number[]>;

export type StageKey = keyof typeof stageHistory;

/** Conversations L0 closed on its own in the last 24 hours, without handing them to L1. */
export const l0ResolvedLast24h = 19;

/** Seven daily points for a trend: the latest six past days, then today's live value. */
export function lastSevenDays(
  past: readonly number[],
  today: number,
): number[] {
  return [...past.slice(-6), today];
}
