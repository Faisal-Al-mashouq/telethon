import { describe, expect, it } from "vitest";
import { aiHistory } from "./fixtures";
import {
  lastSevenDays,
  l0ResolvedLast24h,
  tileHistory,
} from "./overviewHistory";

describe("tileHistory", () => {
  it("holds the six days before today for each tile, as whole counts", () => {
    for (const series of Object.values(tileHistory)) {
      expect(series).toHaveLength(6);
      for (const v of series) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
    }
    expect(Object.keys(tileHistory)).toEqual([
      "review",
      "investigating",
      "withOwner",
      "fixed",
    ]);
  });
});

describe("lastSevenDays", () => {
  it("puts today's live value after the mock past, oldest first", () => {
    expect(lastSevenDays([1, 2, 3, 4, 5, 6], 9)).toEqual([1, 2, 3, 4, 5, 6, 9]);
  });

  it("keeps only the latest six past days", () => {
    expect(lastSevenDays([0, 1, 2, 3, 4, 5, 6, 7], 8)).toEqual([
      2, 3, 4, 5, 6, 7, 8,
    ]);
  });
});

describe("l0ResolvedLast24h", () => {
  it("is in line with L0's 30-day containment", () => {
    const rate = aiHistory.l0Resolved / aiHistory.l0Conversations;
    // About nine cases reach L1 a day in the seed; L0 closes roughly two in three on its own.
    const implied = l0ResolvedLast24h / (l0ResolvedLast24h + 9);
    expect(Math.abs(implied - rate)).toBeLessThan(0.05);
  });
});
