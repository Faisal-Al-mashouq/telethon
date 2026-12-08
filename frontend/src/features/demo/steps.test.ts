import { describe, expect, it } from "vitest";
import {
  BEAT_MS,
  CHAT_REPLAY_MS,
  L1_CHECKS,
  LAST_STEP,
  STEPS,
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
      ...Array(4).fill("sentinel"),
      ...Array(4).fill("relay"),
      "scale",
    ]);
  });

  it("gives only the scale frame several builds: one per operator size", () => {
    expect(STEPS.filter((s) => s.builds > 1).map((s) => s.id)).toEqual([
      "scale",
    ]);
    expect(STEPS[LAST_STEP].builds).toBe(3);
  });

  it("lets L1's seven checks tick in one per beat before the verdict", () => {
    expect(L1_CHECKS).toBe(7);
    expect(STEPS[5].revealMs).toBe(L1_CHECKS * BEAT_MS + 1000);
    expect(STEPS[4].revealMs).toBe(CHAT_REPLAY_MS);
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
