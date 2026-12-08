import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoApiError } from "@/data/api";
import type { SentinelApi } from "@/features/sentinel/sentinelApi";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import {
  esimAwaitingSnapshot,
  esimDone,
  esimEscalated,
  esimIncident,
  esimRunning,
  nextSnapshot,
  openingSnapshot,
} from "@/test/sentinelFixture";
import {
  STREAM_GRACE_MS,
  adaptSentinel,
  findStageIncident,
  useSentinelDriver,
} from "./sentinelDriver";

function fakeApi(patch: Partial<SentinelApi> = {}) {
  let onSnapshot: (s: SentinelSnapshot) => void = () => {};
  let onError: (e: unknown, lost: boolean) => void = () => {};
  const api: SentinelApi = {
    state: vi.fn(async () => openingSnapshot),
    reset: vi.fn(async () => openingSnapshot),
    inject: vi.fn(async () => ({ defect: "esim" as const, events: 1, at: 0 })),
    approve: vi.fn(async () => esimRunning),
    setPlaybook: vi.fn(),
    reject: vi.fn(),
    subscribe: vi.fn((snap, _notice, err) => {
      onSnapshot = snap;
      onError = err ?? (() => {});
      return () => {};
    }),
    ...patch,
  };
  return {
    api,
    push: (s: SentinelSnapshot) => act(() => onSnapshot(s)),
    drop: () => act(() => onError(new Event("error"), true)),
  };
}

const awaiting = nextSnapshot(esimAwaitingSnapshot, {
  incidents: [esimIncident],
});
const done = nextSnapshot(awaiting, {
  incidents: [esimDone],
  humanQueue: esimEscalated,
  metrics: {
    contactsDeflected: 309,
    detectionP50Ms: 380,
    preventedValueSar: 3399,
    affectedCustomers: 312,
  },
});

afterEach(() => vi.useRealTimers());

describe("adaptSentinel", () => {
  it("reads the eSIM incident at Nova and today's tiles from the snapshot", () => {
    const v = adaptSentinel(done);
    expect(v.subscribers).toBe(12000);
    expect(v.incident).toMatchObject({
      id: "inc_002",
      ownerAggregatorId: "nova",
      count: 312,
      rate: 0.18,
      baseline: 0.02,
      n: 1733,
      cap: 200,
      triangulation: { cell: "normal", cohort: "high", line: "normal" },
      remediation: { state: "done", verified: 309, escalated: 3 },
    });
    expect(v.incident?.cohortLabel).toEqual(
      esimIncident.cohortComparison.find((r) => r.isIncidentCohort)?.label,
    );
    expect(v.incident?.humanQueue).toHaveLength(3);
    expect(v.incident?.sentByLanguage).toEqual({ ar: 216, en: 93 });
    expect(v.tiles).toMatchObject({
      affected: 312,
      contacts: 0,
      tickets: 0,
      avoided: 309,
      valueSar: 3399,
      costPerContactSar: 11,
    });
  });

  it("is all clear on a fresh reset", () => {
    expect(findStageIncident(openingSnapshot)).toBeUndefined();
    const v = adaptSentinel(openingSnapshot);
    expect(v.incident).toBeUndefined();
    expect(v.ticker.length).toBeLessThanOrEqual(8);
  });
});

describe("useSentinelDriver", () => {
  it("is staged from the start with no backend, and plays the staged run", () => {
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: null }),
    );
    expect(result.current.lane.mode).toBe("staged");
    act(() => result.current.ensureInjected());
    expect(result.current.view.incident?.count).toBe(312);
  });

  it("drives the live run: reset, plant, approve as Layla, follow the stream", async () => {
    const f = fakeApi();
    const { result, rerender } = renderHook(
      ({ now }) => useSentinelDriver({ now, api: f.api }),
      { initialProps: { now: Date.now() } },
    );
    await act(() => result.current.prepare());
    expect(f.api.reset).toHaveBeenCalledTimes(1);
    expect(result.current.lane.mode).toBe("live");
    expect(result.current.connected).toBe(true);

    act(() => result.current.ensureInjected());
    act(() => result.current.ensureInjected());
    expect(f.api.inject).toHaveBeenCalledTimes(1);
    expect(f.api.inject).toHaveBeenCalledWith("esim");
    f.push(awaiting);
    expect(result.current.view.incident?.id).toBe("inc_002");

    act(() => result.current.ensureApproved());
    await waitFor(() =>
      expect(f.api.approve).toHaveBeenCalledWith("inc_002", "layla"),
    );
    f.push(nextSnapshot(awaiting, { incidents: [esimRunning] }));
    f.push(done);
    rerender({ now: Date.now() });
    expect(result.current.lane.mode).toBe("live");
    expect(result.current.view.tiles.avoided).toBe(309);
  });

  it("takes an already-planted fault as planted", async () => {
    const f = fakeApi({
      inject: vi.fn(async () => {
        throw new DemoApiError("done", 409, false, "already_injected");
      }),
    });
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: f.api }),
    );
    await act(() => result.current.prepare());
    act(() => result.current.ensureInjected());
    f.push(awaiting);
    await act(() => new Promise((r) => setTimeout(r, 150)));
    expect(result.current.lane.mode).toBe("live");
  });

  it("falls back to staged for the rest of the run when a call fails, same numbers", async () => {
    const f = fakeApi({
      inject: vi.fn(async () => {
        throw new DemoApiError("Sentinel unreachable", 0);
      }),
    });
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: f.api }),
    );
    await act(() => result.current.prepare());
    act(() => result.current.ensureInjected());
    await waitFor(() => expect(result.current.lane.mode).toBe("staged"));
    expect(result.current.view.incident?.count).toBe(312);
    // A snapshot arriving later doesn't bring the live numbers back mid-run.
    f.push(done);
    expect(result.current.lane.mode).toBe("staged");
    expect(result.current.view.incident?.id).toBeUndefined();
    // The next run starts live again.
    await act(() => result.current.prepare());
    expect(result.current.lane.mode).toBe("live");
  });

  it("falls back when the reset doesn't answer in time", async () => {
    vi.useFakeTimers();
    const f = fakeApi({ reset: vi.fn(() => new Promise<never>(() => {})) });
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: f.api }),
    );
    let prepared: Promise<void> | undefined;
    act(() => {
      prepared = result.current.prepare();
    });
    await act(async () => {
      vi.advanceTimersByTime(4000);
      await prepared;
    });
    expect(result.current.lane).toMatchObject({ mode: "staged" });
  });

  it("falls back when the stream drops and stays down", async () => {
    vi.useFakeTimers();
    const f = fakeApi();
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: f.api }),
    );
    f.push(openingSnapshot);
    f.drop();
    act(() => vi.advanceTimersByTime(STREAM_GRACE_MS - 100));
    expect(result.current.lane.mode).toBe("live");
    act(() => vi.advanceTimersByTime(200));
    expect(result.current.lane.mode).toBe("staged");
  });

  it("rides out a dropped stream that comes back", () => {
    vi.useFakeTimers();
    const f = fakeApi();
    const { result } = renderHook(() =>
      useSentinelDriver({ now: Date.now(), api: f.api }),
    );
    f.push(openingSnapshot);
    f.drop();
    f.push(nextSnapshot(openingSnapshot));
    act(() => vi.advanceTimersByTime(STREAM_GRACE_MS * 2));
    expect(result.current.lane.mode).toBe("live");
  });

  it("settles a staged fix to its end state", () => {
    const { result, rerender } = renderHook(
      ({ now }) => useSentinelDriver({ now, api: null }),
      { initialProps: { now: Date.now() } },
    );
    act(() => {
      result.current.ensureInjected();
      result.current.ensureApproved();
    });
    rerender({ now: Date.now() });
    expect(result.current.view.incident?.remediation.state).toBe("running");
    act(() => result.current.settle());
    rerender({ now: Date.now() });
    expect(result.current.view.incident?.remediation).toMatchObject({
      state: "done",
      verified: 309,
      escalated: 3,
    });
  });

  it("settles a live fix that is still running: the end state at once, the stream catches up", async () => {
    const f = fakeApi();
    const { result, rerender } = renderHook(
      ({ now }) => useSentinelDriver({ now, api: f.api }),
      { initialProps: { now: Date.now() } },
    );
    f.push(nextSnapshot(awaiting, { incidents: [esimRunning] }));
    act(() => {
      result.current.ensureInjected();
      result.current.ensureApproved();
    });
    rerender({ now: Date.now() });
    expect(result.current.view.incident?.remediation.state).toBe("running");
    act(() => result.current.settle());
    rerender({ now: Date.now() });
    expect(result.current.lane.mode).toBe("live");
    expect(result.current.view.incident?.remediation).toMatchObject({
      state: "done",
      verified: 309,
      escalated: 3,
    });
    expect(result.current.view.tiles.avoided).toBe(309);
    // The real end state arrives and is shown as it is.
    f.push(done);
    rerender({ now: Date.now() });
    expect(result.current.view.tiles.valueSar).toBe(3399);
  });
});
