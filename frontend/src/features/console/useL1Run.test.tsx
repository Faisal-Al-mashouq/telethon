import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { L1Run } from "./l1Run";
import { L1_POLL_MS, useL1Run } from "./useL1Run";

const run = (caseId: string, status: L1Run["status"]): L1Run => ({
  caseId,
  scenarioId: 5,
  mode: "rigged",
  status,
  calls: [],
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useL1Run", () => {
  it("polls while L1 investigates, then stops once the run is done", async () => {
    const answers = [run("CR-1", "running"), run("CR-1", "done")];
    const fetcher = vi.fn(async () => answers.shift() ?? run("CR-1", "done"));
    const { result, rerender } = renderHook(
      ({ live }) => useL1Run("CR-1", live, fetcher),
      { initialProps: { live: true } },
    );
    await flush();
    expect(result.current?.status).toBe("running");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(L1_POLL_MS);
    });
    expect(result.current?.status).toBe("done");
    rerender({ live: false });
    const calls = fetcher.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(L1_POLL_MS * 5);
    });
    expect(fetcher.mock.calls.length).toBe(calls);
  });

  it("never shows another case's run", async () => {
    const fetcher = vi.fn(async (id: string): Promise<L1Run | null> =>
      run(id, "done"),
    );
    const { result, rerender } = renderHook(
      ({ id }) => useL1Run(id, false, fetcher),
      { initialProps: { id: "CR-1" } },
    );
    await flush();
    expect(result.current?.caseId).toBe("CR-1");
    fetcher.mockImplementationOnce(
      () => new Promise<L1Run | null>(() => undefined),
    );
    rerender({ id: "CR-2" });
    expect(result.current).toBeUndefined();
  });

  it("asks again only once the last answer is in, so a slow server isn't flooded", async () => {
    const fetcher = vi.fn(() => new Promise<L1Run | null>(() => {}));
    renderHook(() => useL1Run("CR-1", true, fetcher));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(L1_POLL_MS * 10);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a backend", async () => {
    const { result } = renderHook(() => useL1Run("CR-1", true, null));
    await flush();
    expect(result.current).toBeUndefined();
  });
});
