import { describe, expect, it } from "vitest";
import { aiHistory } from "./fixtures";
import {
  l0ResolvedLast24h,
  lastSevenDays,
  stageHistory,
} from "./overviewHistory";

describe("l0ResolvedLast24h", () => {
  it("is in line with L0's 30-day containment", () => {
    const rate = aiHistory.l0Resolved / aiHistory.l0Conversations;
    // About nine cases reach L1 a day in the seed; L0 closes roughly two in three on its own.
    const implied = l0ResolvedLast24h / (l0ResolvedLast24h + 9);
    expect(Math.abs(implied - rate)).toBeLessThan(0.05);
  });
});

describe("stageHistory", () => {
  const stages = ["report", "diagnose", "approve", "fix", "tell"] as const;

  it("keeps six past days for each relay stage, never today", () => {
    expect(Object.keys(stageHistory)).toEqual([...stages]);
    for (const stage of stages) {
      expect(stageHistory[stage]).toHaveLength(6);
      for (const v of stageHistory[stage]) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("stays at the seeded demo's scale: about nine cases opened a day", () => {
    const mean =
      stageHistory.report.reduce((a, b) => a + b, 0) /
      stageHistory.report.length;
    expect(Math.abs(mean - 9)).toBeLessThanOrEqual(1);
  });

  it("never diagnoses more cases than were opened, nor tells fewer customers than were fixed", () => {
    stageHistory.report.forEach((opened, day) => {
      expect(stageHistory.diagnose[day]).toBeLessThanOrEqual(opened);
      expect(stageHistory.tell[day]).toBeGreaterThanOrEqual(
        stageHistory.fix[day],
      );
    });
  });
});

describe("lastSevenDays", () => {
  it("ends on today's live value, after the latest six past days", () => {
    expect(lastSevenDays([1, 2, 3, 4, 5, 6, 7, 8], 9)).toEqual([
      3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(lastSevenDays(stageHistory.approve, 6)).toEqual([
      ...stageHistory.approve,
      6,
    ]);
  });
});
