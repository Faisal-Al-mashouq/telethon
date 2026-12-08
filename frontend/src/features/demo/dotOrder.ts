// The order the 312 dots of the stage's grid light up in: a fixed shuffle (seeded, never
// Math.random, so every run and every rehearsal looks the same), with the three customers whose
// fix doesn't verify always last. Green fills from the front, so those three stay amber.

export const GRID = { cols: 24, rows: 13 } as const;
export const DOT_COUNT = GRID.cols * GRID.rows;
/** The dots that go to a person in a staged run (DEMO-FLOW.md §2.4). */
export const AMBER_DOTS = [41, 177, 268] as const;

/** mulberry32: a tiny deterministic generator, plenty for a shuffle on stage. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(count: number, seed: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  const random = seeded(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const amber = new Set<number>(AMBER_DOTS);

/** Dot indices in the order they fill: every one of 0..311 once, the amber three last. */
export const DOT_ORDER: readonly number[] = [
  ...shuffled(DOT_COUNT, 312).filter((i) => !amber.has(i)),
  ...AMBER_DOTS,
];

/** Each dot's place in the fill order. */
export const DOT_RANK: readonly number[] = (() => {
  const rank = new Array<number>(DOT_COUNT);
  DOT_ORDER.forEach((dot, place) => {
    rank[dot] = place;
  });
  return rank;
})();

export type DotState = "idle" | "failing" | "verified" | "toPerson";

/**
 * A dot's state with `failing` customers found, `verified` of them fixed and `toPerson` handed to
 * a person. Verified fills from the front of the order, to-a-person from the back.
 */
export function dotState(
  dot: number,
  counts: { failing: number; verified: number; toPerson: number },
): DotState {
  const rank = DOT_RANK[dot];
  if (rank < counts.verified) return "verified";
  if (rank >= DOT_COUNT - counts.toPerson) return "toPerson";
  if (rank < counts.failing) return "failing";
  return "idle";
}
