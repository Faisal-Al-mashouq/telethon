import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SLOW_TICK_MS, useStageClock } from "./useStageClock";

describe("useStageClock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
  });
  afterEach(() => vi.useRealTimers());

  it("ticks four times a second between animations", () => {
    const { result } = renderHook(() => useStageClock(false));
    expect(result.current).toBe(1_000_000);
    act(() => vi.advanceTimersByTime(SLOW_TICK_MS));
    expect(result.current).toBe(1_000_000 + SLOW_TICK_MS);
  });

  it("ticks every frame while an animation runs", () => {
    const { result } = renderHook(() => useStageClock(true));
    act(() => vi.advanceTimersByTime(50));
    expect(result.current).toBeGreaterThan(1_000_000);
    expect(result.current).toBeLessThan(1_000_000 + SLOW_TICK_MS);
  });
});
