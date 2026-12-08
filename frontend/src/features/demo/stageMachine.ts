// The stage's position, as a pure reducer: which frame, which build of it, whether its reveal has
// been settled, and whether the artboard is blanked. Time comes in with each action, so the
// reducer never reads a clock and every transition is testable.

import { LAST_STEP, STEPS } from "./steps";

export interface StageState {
  step: number;
  /** The frame's variant (only the scale frame has several: the operator size). */
  build: number;
  /** When the current build started, ms. */
  startedAt: number;
  /** The reveal was cut short: the frame shows its end state. */
  settled: boolean;
  /** The clicker's "blank" key: the artboard shows only the background. */
  blank: boolean;
}

export type StageAction =
  | { type: "next"; now: number }
  | { type: "back"; now: number }
  | { type: "jump"; step: number; now: number }
  | { type: "build"; build: number; now: number }
  | { type: "settle" }
  | { type: "reset"; now: number }
  | { type: "blank"; on: boolean };

export function initialStage(now: number): StageState {
  return { step: 0, build: 0, startedAt: now, settled: false, blank: false };
}

const clampStep = (step: number) =>
  Math.min(LAST_STEP, Math.max(0, Math.trunc(step)));
const entryBuild = (step: number) => STEPS[step].entryBuild ?? 0;

/** The frame's own reveal (dots filling, checks ticking in) is still running at `now`. */
export function revealing(s: StageState, now: number): boolean {
  return !s.settled && now - s.startedAt < STEPS[s.step].revealMs;
}

/** Ms into the current build, or Infinity once settled: views show their end state then. */
export function revealElapsed(s: StageState, now: number): number {
  return s.settled ? Infinity : Math.max(0, now - s.startedAt);
}

export function stageReducer(s: StageState, a: StageAction): StageState {
  switch (a.type) {
    case "next": {
      // The first press during a reveal settles it; the next one moves on. On the last frame
      // Next only lands the figures: the sizes are picked with 1-3, never cycled by the clicker.
      if (revealing(s, a.now)) return { ...s, settled: true };
      if (s.step >= LAST_STEP) return s;
      return {
        ...s,
        step: s.step + 1,
        build: entryBuild(s.step + 1),
        startedAt: a.now,
        settled: false,
      };
    }
    case "back": {
      // The frame before, in its settled state: nothing live runs again.
      if (s.step === 0) return { ...s, settled: true };
      const step = s.step - 1;
      return {
        ...s,
        step,
        build: entryBuild(step),
        startedAt: a.now,
        settled: true,
      };
    }
    case "jump":
      return {
        ...s,
        step: clampStep(a.step),
        build: entryBuild(clampStep(a.step)),
        startedAt: a.now,
        settled: false,
        blank: false,
      };
    case "build": {
      const builds = STEPS[s.step].builds;
      if (builds < 2) return s;
      const build = Math.min(builds - 1, Math.max(0, Math.trunc(a.build)));
      return { ...s, build, startedAt: a.now, settled: false };
    }
    case "settle":
      return s.settled ? s : { ...s, settled: true };
    case "reset":
      return initialStage(a.now);
    case "blank":
      return s.blank === a.on ? s : { ...s, blank: a.on };
  }
}

/** Keys that must be pressed twice to act: R resets the run, A approves on the L2 frame. */
export type ArmKey = "r" | "a";

export const ARM_WINDOW_MS: Record<ArmKey, number> = { r: 3000, a: 4000 };

export interface Armed {
  key: ArmKey;
  at: number;
}

/**
 * A press of an arming key: the first arms it, a second within the window fires it. A press of the
 * other key, or one after the window, arms afresh.
 */
export function pressArmed(
  armed: Armed | null,
  key: ArmKey,
  now: number,
): { armed: Armed | null; fire: boolean } {
  if (armed && armed.key === key && now - armed.at <= ARM_WINDOW_MS[key])
    return { armed: null, fire: true };
  return { armed: { key, at: now }, fire: false };
}
