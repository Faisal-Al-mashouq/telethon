import { describe, expect, it } from "vitest";
import { aiHistory } from "./fixtures";
import { l0ResolvedLast24h } from "./overviewHistory";

describe("l0ResolvedLast24h", () => {
  it("is in line with L0's 30-day containment", () => {
    const rate = aiHistory.l0Resolved / aiHistory.l0Conversations;
    // About nine cases reach L1 a day in the seed; L0 closes roughly two in three on its own.
    const implied = l0ResolvedLast24h / (l0ResolvedLast24h + 9);
    expect(Math.abs(implied - rate)).toBeLessThan(0.05);
  });
});
