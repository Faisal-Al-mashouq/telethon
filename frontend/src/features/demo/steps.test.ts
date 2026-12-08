import { describe, expect, it } from "vitest";
import {
  CHAT_REPLAY_MS,
  CHECK_BEAT_MS,
  L1_CHECKS,
  LAST_STEP,
  PARTNER_PACE,
  STEPS,
  VERDICT_FADE_MS,
  stepNeeds,
} from "./steps";

describe("steps", () => {
  it("tells the story in nine frames, Sentinel first, the money last", () => {
    expect(STEPS.map((s) => s.id)).toEqual([
      "watching",
      "detect",
      "guardrail",
      "fix",
      "chat",
      "investigate",
      "approve",
      "partner",
      "scale",
    ]);
    expect(LAST_STEP).toBe(8);
    expect(STEPS.map((s) => s.context)).toEqual([
      "watching",
      ...Array(3).fill("sentinel"),
      ...Array(4).fill("relay"),
      "scale",
    ]);
  });

  it("gives only the scale frame several builds, and opens it on the national operator", () => {
    expect(STEPS.filter((s) => s.builds > 1).map((s) => s.id)).toEqual([
      "scale",
    ]);
    expect(STEPS[LAST_STEP].builds).toBe(3);
    // The pitch number: Zain-size, 8.1M lines (OPERATOR_SIZES[2]).
    expect(STEPS[LAST_STEP].entryBuild).toBe(2);
    expect(STEPS.slice(0, LAST_STEP).every((s) => !s.entryBuild)).toBe(true);
  });

  it("ends each reveal on its last visible change, so a press inside it always shows something", () => {
    expect(L1_CHECKS).toBe(7);
    // The last check lands at 6 beats, the verdict fades in at 7.
    expect(STEPS[5].revealMs).toBe(L1_CHECKS * CHECK_BEAT_MS + VERDICT_FADE_MS);
    expect(STEPS[4].revealMs).toBe(CHAT_REPLAY_MS);
    expect(STEPS[7].revealMs).toBe(PARTNER_PACE.fixMs + VERDICT_FADE_MS);
  });

  it("keeps every reveal short enough for a 100 s demo", () => {
    // Nova's agent and Hana's two updates in under 6 s, whatever the live agent takes.
    expect(STEPS[7].revealMs).toBeLessThanOrEqual(6000);
    expect(PARTNER_PACE.ackMs).toBeLessThan(PARTNER_PACE.statusMs);
    expect(PARTNER_PACE.statusMs).toBeLessThan(PARTNER_PACE.fixMs);
    expect(STEPS[4].revealMs).toBeLessThanOrEqual(7000);
    expect(STEPS[5].revealMs).toBeLessThanOrEqual(5000);
    const total = STEPS.reduce((sum, s) => sum + s.revealMs, 0);
    expect(total).toBeLessThanOrEqual(35_000);
  });

  it("brings the lanes as far as the frame needs, whatever the route in", () => {
    expect(stepNeeds(0)).toEqual({
      injected: false,
      sentinelApproved: false,
      spawned: false,
      relayApproved: false,
    });
    expect(stepNeeds(2)).toMatchObject({
      injected: true,
      sentinelApproved: false,
    });
    expect(stepNeeds(3).sentinelApproved).toBe(true);
    expect(stepNeeds(6)).toMatchObject({ spawned: true, relayApproved: false });
    expect(stepNeeds(7).relayApproved).toBe(true);
  });
});
