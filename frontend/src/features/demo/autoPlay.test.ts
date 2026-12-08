import { describe, expect, it } from "vitest";
import {
  AUTO_APPROVE_MS,
  AUTO_DWELL_MS,
  AUTO_REPRESS_MS,
  AUTO_SCALE_READ_MS,
  autoPress,
  autoRunMs,
} from "./autoPlay";
import { LAST_STEP, STEPS } from "./steps";

describe("auto-play pace", () => {
  it("gives every frame its reveal plus time to read it", () => {
    expect(AUTO_DWELL_MS).toHaveLength(LAST_STEP);
    STEPS.slice(0, LAST_STEP).forEach((s, i) =>
      expect(AUTO_DWELL_MS[i]).toBeGreaterThanOrEqual(s.revealMs + 3000),
    );
  });

  it("plays steps 0-8 in under 100 s, the money frame read to the end", () => {
    expect(autoRunMs() + AUTO_SCALE_READ_MS).toBeLessThanOrEqual(100_000);
    expect(autoRunMs()).toBeGreaterThan(60_000);
  });
});

describe("autoPress", () => {
  it("presses Next once the frame has had its time, and not before", () => {
    expect(autoPress(1, AUTO_DWELL_MS[1] - 1, Infinity, false)).toBe(false);
    expect(autoPress(1, AUTO_DWELL_MS[1], Infinity, false)).toBe(true);
  });

  it("leaves a gap between its presses, so the guardrail's button can show pressed", () => {
    expect(autoPress(2, 60_000, AUTO_REPRESS_MS - 1, false)).toBe(false);
    expect(autoPress(2, 60_000, AUTO_REPRESS_MS, false)).toBe(true);
  });

  it("approves on the L2 frame first, then moves on at the frame's pace", () => {
    const approve = STEPS.findIndex((s) => s.id === "approve");
    expect(autoPress(approve, AUTO_APPROVE_MS - 1, Infinity, false)).toBe(
      false,
    );
    expect(autoPress(approve, AUTO_APPROVE_MS, Infinity, false)).toBe(true);
    expect(autoPress(approve, AUTO_APPROVE_MS + 1000, Infinity, true)).toBe(
      false,
    );
    expect(autoPress(approve, AUTO_DWELL_MS[approve], Infinity, true)).toBe(
      true,
    );
  });

  it("stops on the money frame", () => {
    expect(autoPress(LAST_STEP, 10 * 60_000, Infinity, true)).toBe(false);
  });
});
