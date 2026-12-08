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

async function poll(ms = 5000) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
  });
  await flush();
}

describe("useSentinelSnapshot", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is off, and asks nobody, in local mode", async () => {
    const { result } = renderHook(() => useSentinelSnapshot(null));
    expect(result.current).toEqual({ status: "off" });
    await poll(20_000);
    expect(result.current).toEqual({ status: "off" });
  });

  it("is pending until the first answer, so the page can hold Sentinel's place", () => {
    const api = { state: vi.fn(() => new Promise<SentinelSnapshot>(() => {})) };
    const { result } = renderHook(() => useSentinelSnapshot(api));
    expect(result.current).toEqual({ status: "pending" });
    expect(api.state).toHaveBeenCalledTimes(1);
  });

  it("asks straight away, then polls on its own instead of opening a stream", async () => {
    const api = fakeApi(openingSnapshot, fullDemoSnapshot);
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    expect(result.current).toEqual({
      status: "live",
      snapshot: openingSnapshot,
    });
    await poll();
    expect(api.state).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual({
      status: "live",
      snapshot: fullDemoSnapshot,
    });
  });

  it("keeps the last snapshot through a missed poll or two", async () => {
    const api = fakeApi(openingSnapshot);
    api.state.mockReset();
    api.state
      .mockResolvedValueOnce(openingSnapshot)
      .mockRejectedValueOnce(new Error("blip"))
      .mockRejectedValueOnce(new Error("blip"))
      .mockResolvedValueOnce(fullDemoSnapshot);
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    await poll();
    await poll();
    expect(result.current).toEqual({
      status: "live",
      snapshot: openingSnapshot,
    });
    await poll();
    expect(result.current).toEqual({
      status: "live",
      snapshot: fullDemoSnapshot,
    });
  });

  it("lets Sentinel go only after three polls in a row fail", async () => {
    const api = fakeApi(openingSnapshot);
    api.state.mockReset();
    api.state
      .mockResolvedValueOnce(openingSnapshot)
      .mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    await poll();
    await poll();
    expect(result.current.status).toBe("live");
    await poll();
    expect(result.current).toEqual({ status: "lost" });
  });

  it("gives up waiting for a first answer that never comes", async () => {
    const api = { state: vi.fn().mockRejectedValue(new Error("down")) };
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await flush();
    expect(result.current).toEqual({ status: "pending" });
    await poll();
    await poll();
    expect(result.current).toEqual({ status: "lost" });
  });

  it("skips a tick while the last request is still out, so answers never arrive out of order", async () => {
    let answer: (s: SentinelSnapshot) => void = () => {};
    const api = {
      state: vi.fn(
        () =>
          new Promise<SentinelSnapshot>((resolve) => {
            answer = resolve;
          }),
      ),
    };
    const { result } = renderHook(() => useSentinelSnapshot(api, 5000));
    await poll();
    await poll();
    expect(api.state).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer(openingSnapshot);
      await Promise.resolve();
    });
    expect(result.current.status).toBe("live");
    await poll();
    expect(api.state).toHaveBeenCalledTimes(2);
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
