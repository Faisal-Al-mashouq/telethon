import { describe, expect, it } from "vitest";
import {
  ARM_WINDOW_MS,
  initialStage,
  pressArmed,
  revealElapsed,
  revealing,
  stageReducer,
  type StageState,
} from "./stageMachine";
import { LAST_STEP, STEPS } from "./steps";

const at = (step: number, patch: Partial<StageState> = {}): StageState => ({
  ...initialStage(0),
  step,
  ...patch,
});

describe("stageReducer", () => {
  it("starts on the first frame, unsettled and shown", () => {
    expect(initialStage(5)).toEqual({
      step: 0,
      build: 0,
      startedAt: 5,
      settled: false,
      blank: false,
    });
  });

  it("settles a frame whose reveal is still running, then moves on with the next press", () => {
    const detect = at(1, { startedAt: 1000 });
    expect(revealing(detect, 1500)).toBe(true);
    const settled = stageReducer(detect, { type: "next", now: 1500 });
    expect(settled).toMatchObject({ step: 1, settled: true });
    expect(revealing(settled, 1500)).toBe(false);
    expect(stageReducer(settled, { type: "next", now: 1600 })).toMatchObject({
      step: 2,
      build: 0,
      startedAt: 1600,
      settled: false,
    });
  });

  it("moves straight on once the reveal has run its course", () => {
    const detect = at(1, { startedAt: 0 });
    const after = STEPS[1].revealMs + 1;
    expect(stageReducer(detect, { type: "next", now: after }).step).toBe(2);
  });

  it("opens the scale frame on its entry size, and Next there does nothing once it has counted up", () => {
    const seven = at(LAST_STEP - 1, { startedAt: 0, settled: true });
    const s = stageReducer(seven, { type: "next", now: 10_000 });
    expect(s).toMatchObject({ step: LAST_STEP, build: 2, settled: false });
    // A press while the figures count up lands them; after that Next is a no-op.
    const landed = stageReducer(s, { type: "next", now: 10_100 });
    expect(landed).toMatchObject({ step: LAST_STEP, build: 2, settled: true });
    expect(stageReducer(landed, { type: "next", now: 20_000 })).toBe(landed);
    // Another size picked with 1-3: Next still stays put.
    const small = stageReducer(landed, {
      type: "build",
      build: 0,
      now: 30_000,
    });
    expect(small.build).toBe(0);
    expect(stageReducer(small, { type: "next", now: 40_000 })).toBe(small);
  });

  it("goes back to the frame before, settled, with no reveal to replay", () => {
    const s = stageReducer(at(4), { type: "back", now: 50 });
    expect(s).toMatchObject({ step: 3, settled: true, startedAt: 50 });
    expect(revealElapsed(s, 60)).toBe(Infinity);
    const toScale = stageReducer(at(LAST_STEP), { type: "back", now: 0 });
    expect(toScale.step).toBe(LAST_STEP - 1);
    expect(stageReducer(at(LAST_STEP), { type: "back", now: 0 }).build).toBe(0);
    expect(stageReducer(at(0), { type: "back", now: 0 }).step).toBe(0);
  });

  it("jumps to any frame for rehearsal, clamped to the nine frames", () => {
    expect(
      stageReducer(at(0), { type: "jump", step: 6, now: 9 }),
    ).toMatchObject({ step: 6, startedAt: 9, settled: false });
    expect(
      stageReducer(at(0), { type: "jump", step: 42, now: 0 }),
    ).toMatchObject({ step: LAST_STEP, build: 2 });
    expect(stageReducer(at(3), { type: "jump", step: -1, now: 0 }).step).toBe(
      0,
    );
  });

  it("picks an operator size only on the scale frame", () => {
    expect(
      stageReducer(at(LAST_STEP), { type: "build", build: 2, now: 7 }),
    ).toMatchObject({ build: 2, startedAt: 7 });
    const chat = at(4);
    expect(stageReducer(chat, { type: "build", build: 2, now: 7 })).toBe(chat);
  });

  it("resets to the first frame and blanks or shows the artboard", () => {
    const s = stageReducer(at(6, { blank: true }), { type: "reset", now: 3 });
    expect(s).toEqual(initialStage(3));
    expect(stageReducer(at(2), { type: "blank", on: true }).blank).toBe(true);
    const shown = at(2);
    expect(stageReducer(shown, { type: "blank", on: false })).toBe(shown);
  });

  it("reads elapsed reveal time from the build's start", () => {
    expect(revealElapsed(at(1, { startedAt: 100 }), 350)).toBe(250);
    expect(revealElapsed(at(1, { startedAt: 100 }), 50)).toBe(0);
  });
});

describe("pressArmed", () => {
  it("fires on a second press within the window", () => {
    const first = pressArmed(null, "r", 0);
    expect(first).toEqual({ armed: { key: "r", at: 0 }, fire: false });
    expect(pressArmed(first.armed, "r", ARM_WINDOW_MS.r)).toEqual({
      armed: null,
      fire: true,
    });
  });

  it("arms afresh after the window or on the other key", () => {
    const r = pressArmed(null, "r", 0).armed;
    expect(pressArmed(r, "r", ARM_WINDOW_MS.r + 1).fire).toBe(false);
    expect(pressArmed(r, "a", 10)).toEqual({
      armed: { key: "a", at: 10 },
      fire: false,
    });
    expect(ARM_WINDOW_MS.a).toBe(4000);
  });
});
