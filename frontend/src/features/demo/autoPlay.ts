// Auto-play (key P): the stage advances itself at the pitch's target pace, so a rehearsal can
// time the demo and a presenter can talk without the clicker. Any key takes back control.

import { LAST_STEP, STEPS } from "./steps";

/**
 * How long each frame (0-7) stays up before auto-play presses Next, from the frame's start: its
 * reveal plus a few seconds to read it. Steps 0-8 come in at about 90 s with the money frame read.
 */
export const AUTO_DWELL_MS: readonly number[] = [
  5_000, // 0 all clear
  10_000, // 1 detect: the dots fill, the rate bars, the owner
  7_000, // 2 guardrail: the press shows, then the fix
  11_000, // 3 the fix verifies (~8 s live)
  10_000, // 4 Hana's chat (~6.5 s)
  9_500, // 5 L1's checks and verdict (~4.7 s)
  6_000, // 6 L2 approves at AUTO_APPROVE_MS
  7_500, // 7 Nova fixes it, Hana told (~3.7 s)
];
/** On the L2 frame, when auto-play makes the approval (A A). */
export const AUTO_APPROVE_MS = 2_000;
/** The least time between two auto presses (the guardrail's press shows for 450 ms). */
export const AUTO_REPRESS_MS = 700;
/** How long the money frame is read at the end; auto-play stops there. */
export const AUTO_SCALE_READ_MS = 15_000;

/** Ms from step 0 to the money frame at auto-play's pace. */
export function autoRunMs(): number {
  return AUTO_DWELL_MS.reduce((sum, ms) => sum + ms, 0);
}

/**
 * Whether auto-play presses Next now: `onStepMs` into the frame, `sinceLastMs` after its last
 * press, `approved` once the L2 frame's approval has been asked for.
 */
export function autoPress(
  step: number,
  onStepMs: number,
  sinceLastMs: number,
  approved: boolean,
): boolean {
  if (step >= LAST_STEP || sinceLastMs < AUTO_REPRESS_MS) return false;
  if (STEPS[step].id === "approve" && !approved)
    return onStepMs >= AUTO_APPROVE_MS;
  return onStepMs >= AUTO_DWELL_MS[step];
}
