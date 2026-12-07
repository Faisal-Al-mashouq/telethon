// Mock history for the overview. Only the past lives here: today's numbers always come from
// the live demo, so a chart never disagrees with the cases on screen.

/**
 * Each stat tile's value at the close of the six days before today, oldest first. Needs review
 * and L1 investigating are queue sizes at close; with owners is open cases; fixed is per day.
 */
export const tileHistory = {
  review: [4, 7, 5, 8, 3, 5],
  investigating: [1, 2, 0, 3, 1, 2],
  withOwner: [3, 2, 4, 2, 3, 2],
  fixed: [5, 6, 4, 7, 5, 6],
} as const satisfies Record<string, readonly number[]>;

export type TileKey = keyof typeof tileHistory;

/** Conversations L0 closed on its own in the last 24 hours, without handing them to L1. */
export const l0ResolvedLast24h = 19;

/** Seven daily points for a tile: the latest six past days, then today's live value. */
export function lastSevenDays(
  past: readonly number[],
  today: number,
): number[] {
  return [...past.slice(-6), today];
}
