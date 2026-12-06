import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "./clock";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("useNow", () => {
  it("ticks once a second, shared by every caller", () => {
    const a = renderHook(() => useNow());
    const b = renderHook(() => useNow());
    expect(a.result.current).toBe(T0);
    act(() => vi.advanceTimersByTime(1000));
    expect(a.result.current).toBe(T0 + 1000);
    expect(b.result.current).toBe(a.result.current);
  });
});
