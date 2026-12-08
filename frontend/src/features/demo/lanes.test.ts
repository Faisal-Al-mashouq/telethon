import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LaneTimeout,
  TIMEOUTS,
  easeOut,
  fallBack,
  initialLane,
  waitUntil,
  withTimeout,
} from "./lanes";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("lanes", () => {
  it("start live only when there is something to drive", () => {
    expect(initialLane(true)).toEqual({ mode: "live" });
    expect(initialLane(false)).toEqual({
      mode: "staged",
      reason: "no backend",
    });
  });

  it("fall back once and stay staged, keeping the first reason", () => {
    const staged = fallBack(initialLane(true), "inject failed");
    expect(staged).toEqual({ mode: "staged", reason: "inject failed" });
    expect(fallBack(staged, "approve timed out")).toBe(staged);
  });

  it("give each live step the budget of DEMO-FLOW §2.3", () => {
    expect(TIMEOUTS).toMatchObject({
      sentinelReset: 4000,
      inject: 4000,
      approveRunning: 3000,
      fixDone: 15000,
      escalate: 3000,
      l1Verdict: 25000,
      relayApprove: 3000,
      partnerFixed: 30000,
    });
  });
});

describe("withTimeout", () => {
  it("passes a timely answer through", async () => {
    await expect(withTimeout(Promise.resolve(7), 100, "x")).resolves.toBe(7);
  });

  it("rejects with a LaneTimeout when the call is too slow", async () => {
    const slow = new Promise(() => {});
    const raced = withTimeout(slow, 4000, "inject");
    vi.advanceTimersByTime(4000);
    await expect(raced).rejects.toBeInstanceOf(LaneTimeout);
    await expect(raced).rejects.toThrow("inject timed out");
  });
});

describe("waitUntil", () => {
  it("resolves true as soon as the condition holds", async () => {
    let ready = false;
    const waiting = waitUntil(() => ready, 1000);
    vi.advanceTimersByTime(300);
    ready = true;
    vi.advanceTimersByTime(100);
    await expect(waiting).resolves.toBe(true);
  });

  it("resolves false when a later check throws, instead of hanging", async () => {
    let calls = 0;
    const waiting = waitUntil(() => {
      calls += 1;
      if (calls > 1) throw new Error("bad store");
      return false;
    }, 1000);
    vi.advanceTimersByTime(100);
    await expect(waiting).resolves.toBe(false);
  });

  it("resolves false after the budget, or when cancelled", async () => {
    const late = waitUntil(() => false, 500);
    vi.advanceTimersByTime(600);
    await expect(late).resolves.toBe(false);
    let stop = false;
    const cancelled = waitUntil(() => false, 10_000, {
      cancelled: () => stop,
    });
    stop = true;
    vi.advanceTimersByTime(100);
    await expect(cancelled).resolves.toBe(false);
  });
});

describe("easeOut", () => {
  it("rises from 0 to 1 over the duration, fastest at the start", () => {
    expect(easeOut(0, 1000)).toBe(0);
    expect(easeOut(1000, 1000)).toBe(1);
    expect(easeOut(5000, 1000)).toBe(1);
    expect(easeOut(500, 1000)).toBeCloseTo(0.875);
    expect(easeOut(100, 0)).toBe(1);
  });
});
