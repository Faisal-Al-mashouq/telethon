import { describe, expect, it } from "vitest";
import {
  AMBER_DOTS,
  DOT_COUNT,
  DOT_ORDER,
  DOT_RANK,
  GRID,
  dotState,
} from "./dotOrder";

describe("dotOrder", () => {
  it("is a 24 × 13 grid of exactly 312", () => {
    expect(GRID).toEqual({ cols: 24, rows: 13 });
    expect(DOT_COUNT).toBe(312);
  });

  it("orders every dot once, the same on every load, the amber three last", () => {
    expect([...DOT_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 312 }, (_, i) => i),
    );
    expect(DOT_ORDER.slice(-3)).toEqual([...AMBER_DOTS]);
    // Shuffled, not left to right.
    expect(DOT_ORDER.slice(0, 10)).not.toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(DOT_RANK[DOT_ORDER[5]]).toBe(5);
  });

  it("fills failing from the front, verified over it, and the last ones to a person", () => {
    const first = DOT_ORDER[0];
    const last = DOT_ORDER[311];
    expect(dotState(first, { failing: 0, verified: 0, toPerson: 0 })).toBe(
      "idle",
    );
    expect(dotState(first, { failing: 1, verified: 0, toPerson: 0 })).toBe(
      "failing",
    );
    const done = { failing: 312, verified: 309, toPerson: 3 };
    const states = Array.from({ length: 312 }, (_, i) => dotState(i, done));
    expect(states.filter((s) => s === "verified")).toHaveLength(309);
    expect(states.filter((s) => s === "toPerson")).toHaveLength(3);
    for (const i of AMBER_DOTS) expect(states[i]).toBe("toPerson");
    expect(dotState(last, { failing: 312, verified: 100, toPerson: 0 })).toBe(
      "failing",
    );
  });
});
