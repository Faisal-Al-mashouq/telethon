import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SentinelApi } from "@/features/sentinel/sentinelApi";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import { fullDemoSnapshot, openingSnapshot } from "@/test/sentinelFixture";
import { useSentinelSnapshot } from "./useSentinelSnapshot";

function fakeApi(...snapshots: SentinelSnapshot[]) {
  const state = vi.fn<SentinelApi["state"]>();
  for (const s of snapshots) state.mockResolvedValueOnce(s);
  state.mockResolvedValue(snapshots[snapshots.length - 1]);
  return { state };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useSentinelSnapshot", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("has nothing without a backend (local mode)", () => {
    const { result } = renderHook(() => useSentinelSnapshot(undefined));
    expect(result.current).toBeUndefined();
  });

  it("has nothing until the first answer", () => {
    const api = { state: vi.fn(() => new Promise<SentinelSnapshot>(() => {})) };
    const { result } = renderHook(() => useSentinelSnapshot(api));
    expect(result.current).toBeUndefined();
    expect(api.state).toHaveBeenCalledTimes(1);
  });

  it("asks straight away, then polls on its own instead of opening a stream", async () => {
    const api = fakeApi(openingSnapshot, fullDemoSnapshot);
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    expect(result.current).toBe(openingSnapshot);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(api.state).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(fullDemoSnapshot);
  });

  it("forgets the last snapshot when the server stops answering", async () => {
    const api = fakeApi(openingSnapshot);
    api.state.mockReset();
    api.state
      .mockResolvedValueOnce(openingSnapshot)
      .mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    expect(result.current).toBe(openingSnapshot);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    await flush();
    expect(result.current).toBeUndefined();
  });

  it("stops polling once unmounted", async () => {
    const api = fakeApi(openingSnapshot);
    const { unmount } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    unmount();
    vi.advanceTimersByTime(20_000);
    expect(api.state).toHaveBeenCalledTimes(1);
  });
});
