import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { scorecard } from "@/data/selectors";
import { agentStats } from "./select";

const now = Date.parse("2026-12-07T09:30:00Z");

describe("agentStats", () => {
  it("uses the scorecard's numbers, so the two pages agree", () => {
    const d = createInitialData(now);
    const s = scorecard(d, now);
    const stats = agentStats(d, now);
    expect(stats.l0.conversations).toBe(s.l0Conversations);
    expect(stats.l0.containment).toBe(s.l0Containment);
    expect(stats.l0.handoffs).toBe(
      Math.round(s.l0Conversations * (1 - s.l0Containment)),
    );
    expect(stats.l1.verdicts).toBe(s.l1Verdicts);
    expect(stats.l1.accuracy).toBe(s.l1Accuracy);
  });

  it("averages L1's confidence over the live cases", () => {
    const d = createInitialData(now);
    const cases = Object.values(d.cases);
    expect(cases.length).toBeGreaterThan(0);
    const mean =
      cases.reduce((t, c) => t + c.verdict.confidence, 0) / cases.length;
    expect(agentStats(d, now).l1.confidence).toBeCloseTo(mean);
  });

  it("has no average confidence before there are cases", () => {
    const d = { ...createInitialData(now), cases: {} };
    expect(agentStats(d, now).l1.confidence).toBeUndefined();
  });
});
