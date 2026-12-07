import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoApi } from "@/data/api";
import type { Command } from "@/data/commands";
import { createInitialData } from "@/data/engine";
import type { DemoData } from "@/data/state";
import {
  STORAGE_KEY,
  configureDemoBackend,
  hydrateDemo,
  useDemo,
} from "./demo";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SERVER = createInitialData(T0 - 5_000);

/** A backend in memory: records commands, answers with a canned snapshot, and pushes stream events on demand. */
function fakeApi(reply: (cmd: Command) => Promise<DemoData>) {
  const sent: Command[] = [];
  let push: ((d: DemoData) => void) | undefined;
  const unsubscribe = vi.fn();
  const api: DemoApi = {
    send: (cmd) => {
      sent.push(cmd);
      return reply(cmd);
    },
    subscribe: (onData) => {
      push = onData;
      return unsubscribe;
    },
  };
  return {
    api,
    sent,
    unsubscribe,
    push: (d: DemoData) => push?.(d),
    get subscribed() {
      return push !== undefined;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  useDemo.setState({ data: createInitialData(0), ready: false });
});
afterEach(() => {
  configureDemoBackend(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("demo store, remote mode", () => {
  // First, so no earlier hydrateDemo() in this file has installed the listener already.
  it("does not follow other tabs' storage in remote mode", async () => {
    const add = vi.spyOn(window, "addEventListener");
    configureDemoBackend(fakeApi(async () => SERVER).api);
    await hydrateDemo();
    expect(add.mock.calls.some(([type]) => type === "storage")).toBe(false);
  });

  it("sends an action as a Command and adopts the returned snapshot", async () => {
    const after = { ...SERVER, agentAuto: false };
    const server = fakeApi(async () => after);
    configureDemoBackend(server.api);

    act(() => useDemo.getState().reject("CR-24811", "Wrong owner"));
    await act(async () => {});

    expect(server.sent).toEqual([
      { type: "reject", caseId: "CR-24811", reason: "Wrong owner" },
    ]);
    expect(useDemo.getState().data).toBe(after);
  });

  it("routes setAgentAuto and reset through the backend too", async () => {
    const server = fakeApi(async () => SERVER);
    configureDemoBackend(server.api);
    const before = useDemo.getState().data;

    act(() => useDemo.getState().setAgentAuto(false));
    act(() => useDemo.getState().reset());

    expect(server.sent).toEqual([
      { type: "setAgentAuto", on: false },
      { type: "reset" },
    ]);
    // Nothing changes locally until the server answers.
    expect(useDemo.getState().data).toBe(before);
  });

  it("leaves ticking to the server", () => {
    configureDemoBackend(fakeApi(async () => SERVER).api);
    const before = useDemo.getState().data;
    vi.setSystemTime(T0 + 60_000);
    act(() => useDemo.getState().tick());
    expect(useDemo.getState().data).toBe(before);
  });

  it("keeps the data and does not throw when the backend rejects", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const server = fakeApi(async () => {
      throw new Error("Unknown case: CR-1");
    });
    configureDemoBackend(server.api);
    const before = useDemo.getState().data;

    expect(() => useDemo.getState().approve("CR-1")).not.toThrow();
    await act(async () => {});

    expect(useDemo.getState().data).toBe(before);
    expect(error).toHaveBeenCalled();
  });

  it("hydrates from the stream: adopts each snapshot and becomes ready on the first", async () => {
    const server = fakeApi(async () => SERVER);
    configureDemoBackend(server.api);

    await hydrateDemo();
    expect(server.subscribed).toBe(true);
    expect(useDemo.getState().ready).toBe(false);

    act(() => server.push(SERVER));
    expect(useDemo.getState().ready).toBe(true);
    expect(useDemo.getState().data).toBe(SERVER);

    const next = { ...SERVER, agentAuto: false };
    act(() => server.push(next));
    expect(useDemo.getState().data).toBe(next);
  });

  it("ignores demo data stored by local mode and does not store the server's", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          data: createInitialData(T0 - 99_000),
          presenterTimer: { startedAt: T0 - 1_000 },
          presenterOpen: false,
        },
        version: 1,
      }),
    );
    const server = fakeApi(async () => SERVER);
    configureDemoBackend(server.api);

    await hydrateDemo();
    expect(useDemo.getState().data.demoStartedAt).toBe(0);
    // The presenter's own state still comes back from the browser.
    expect(useDemo.getState().presenterTimer).toEqual({
      startedAt: T0 - 1_000,
    });
    expect(useDemo.getState().presenterOpen).toBe(false);

    act(() => server.push(SERVER));
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!);
    expect(stored.state).not.toHaveProperty("data");
    expect(stored.state.presenterOpen).toBe(false);
  });

  it("closes the stream when the backend is switched off", async () => {
    const server = fakeApi(async () => SERVER);
    configureDemoBackend(server.api);
    await hydrateDemo();
    configureDemoBackend(undefined);
    expect(server.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
