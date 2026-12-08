import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY, hydrateDemo, useDemo, whenApplied } from "./demo";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("demo store", () => {
  it("creates fresh demo data on first hydration and marks itself ready", async () => {
    await hydrateDemo();
    const s = useDemo.getState();
    expect(s.ready).toBe(true);
    expect(s.data.demoStartedAt).toBe(T0);
    expect(Object.keys(s.data.cases).length).toBeGreaterThan(5);
  });

  it("runs actions through the engine at the current time and persists them", async () => {
    await hydrateDemo();
    act(() => useDemo.getState().reveal("CR-24811"));
    const c = useDemo.getState().data.cases["CR-24811"];
    expect(c.actions.at(-1)).toMatchObject({
      kind: "revealed",
      by: "layla",
      at: T0,
    });
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("revealed");
  });

  it("resets to a fresh demo", async () => {
    await hydrateDemo();
    act(() => useDemo.getState().trigger(2));
    vi.setSystemTime(T0 + 60_000);
    act(() => useDemo.getState().reset());
    const d = useDemo.getState().data;
    expect(d.demoStartedAt).toBe(T0 + 60_000);
    expect(Object.values(d.cases).some((c) => c.openedAt === T0)).toBe(false);
  });

  it("discards stored data from an older version", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { data: { version: 0 } }, version: 0 }),
    );
    await hydrateDemo();
    expect(useDemo.getState().data.version).toBe(1);
  });

  it("starts a fresh demo when the stored one is from an earlier day", async () => {
    // Yesterday's rehearsal would open with every SLA long overdue.
    const { createInitialData } = await import("@/data/engine");
    const stale = createInitialData(T0 - 13 * 60 * 60_000);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { data: stale }, version: 1 }),
    );
    await hydrateDemo();
    expect(useDemo.getState().data.demoStartedAt).toBe(T0);
  });

  it("keeps a demo stored earlier today", async () => {
    const { createInitialData } = await import("@/data/engine");
    const recent = createInitialData(T0 - 2 * 60 * 60_000);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { data: recent }, version: 1 }),
    );
    await hydrateDemo();
    expect(useDemo.getState().data.demoStartedAt).toBe(recent.demoStartedAt);
  });

  it("applies an action at once, so feedback after it runs straight away", async () => {
    await hydrateDemo();
    const applied = vi.fn();
    const failed = vi.fn();
    const result = useDemo.getState().reveal("CR-24811");
    expect(result).toBeUndefined();
    whenApplied(result, applied, failed);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it("starts, stops and resets the presenter timer", async () => {
    await hydrateDemo();
    act(() => useDemo.getState().timer("start"));
    vi.setSystemTime(T0 + 90_000);
    act(() => useDemo.getState().timer("stop"));
    expect(useDemo.getState().presenterTimer).toEqual({
      startedAt: T0,
      stoppedAt: T0 + 90_000,
    });
    act(() => useDemo.getState().timer("reset"));
    expect(useDemo.getState().presenterTimer).toEqual({});
  });

  it("keeps the presenter panel hidden on every load, even if it was open last time", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { presenterOpen: true }, version: 1 }),
    );
    await hydrateDemo();
    expect(useDemo.getState().presenterOpen).toBe(false);

    act(() => useDemo.getState().setPresenterOpen(true));
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state).not.toHaveProperty("presenterOpen");
  });

  it("remembers whether keyboard shortcuts are on", async () => {
    expect(useDemo.getState().shortcuts).toBe(true);
    act(() => useDemo.getState().setShortcuts(false));
    expect(useDemo.getState().shortcuts).toBe(false);
    expect(localStorage.getItem("caserelay-demo-v1")).toContain(
      '"shortcuts":false',
    );
    act(() => useDemo.getState().setShortcuts(true));
  });
});
