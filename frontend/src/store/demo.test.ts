import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY, hydrateDemo, useDemo } from "./demo";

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

  it("remembers whether keyboard shortcuts are on", async () => {
    await hydrateDemo();
    expect(useDemo.getState().shortcuts).toBe(true);
    act(() => useDemo.getState().setShortcuts(false));
    expect(useDemo.getState().shortcuts).toBe(false);
    expect(localStorage.getItem("caserelay-demo-v1")).toContain(
      '"shortcuts":false',
    );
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
});
