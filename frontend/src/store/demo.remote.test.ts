import { act } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DemoApiError,
  createDemoApi,
  type DemoApi,
  type Snapshot,
} from "@/data/api";
import type { Command } from "@/data/commands";
import { createInitialData } from "@/data/engine";
import type { DemoData } from "@/data/state";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";
import {
  STORAGE_KEY,
  configureDemoBackend,
  hydrateDemo,
  useDemo,
  whenApplied,
} from "./demo";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    message: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SERVER = createInitialData(T0 - 5_000);

/** A server answer with no revision header, like an older backend's. */
const unversioned = (data: DemoData): Snapshot => ({
  data,
  revision: undefined,
});

/** A backend in memory: records commands, answers with a canned snapshot, and pushes stream events on demand. */
function fakeApi(reply: (cmd: Command) => Promise<Snapshot>) {
  const sent: Command[] = [];
  let push: ((d: DemoData, revision: number | undefined) => void) | undefined;
  let fail: ((e: unknown, connectionLost: boolean) => void) | undefined;
  const unsubscribe = vi.fn();
  const api: DemoApi = {
    send: (cmd) => {
      sent.push(cmd);
      return reply(cmd);
    },
    subscribe: (onData, onError) => {
      push = onData;
      fail = onError;
      return unsubscribe;
    },
  };
  return {
    api,
    sent,
    unsubscribe,
    push: (d: DemoData, revision?: number) => push?.(d, revision),
    /** The stream drops (or, with `connectionLost` false, sends something unreadable). */
    fail: (connectionLost = true) => fail?.(new Event("error"), connectionLost),
    get subscribed() {
      return push !== undefined;
    },
  };
}

/** A copy of the server's data that can be told apart from the others. */
const version = (n: number): DemoData => ({ ...SERVER, demoStartedAt: n });

/** A reply that settles when the test says so. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  useDemo.setState({ data: createInitialData(0), ready: false });
  document.documentElement.lang = "en";
  vi.mocked(toast).mockClear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.dismiss).mockClear();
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
    configureDemoBackend(fakeApi(async () => unversioned(SERVER)).api);
    await hydrateDemo();
    expect(add.mock.calls.some(([type]) => type === "storage")).toBe(false);
  });

  it("sends an action as a Command and adopts the returned snapshot", async () => {
    const after = { ...SERVER, agentAuto: false };
    const server = fakeApi(async () => unversioned(after));
    configureDemoBackend(server.api);

    act(() => useDemo.getState().reject("CR-24811", "Wrong owner"));
    await act(async () => {});

    expect(server.sent).toEqual([
      { type: "reject", caseId: "CR-24811", reason: "Wrong owner" },
    ]);
    expect(useDemo.getState().data).toBe(after);
  });

  it("routes setAgentAuto and reset through the backend too", async () => {
    const server = fakeApi(async () => unversioned(SERVER));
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
    configureDemoBackend(fakeApi(async () => unversioned(SERVER)).api);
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
    const server = fakeApi(async () => unversioned(SERVER));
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
    const server = fakeApi(async () => unversioned(SERVER));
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
  });

  it("closes the stream when the backend is switched off", async () => {
    const server = fakeApi(async () => unversioned(SERVER));
    configureDemoBackend(server.api);
    await hydrateDemo();
    configureDemoBackend(undefined);
    expect(server.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("demo store, remote mode: revisions", () => {
  async function streaming(reply: (cmd: Command) => Promise<Snapshot>) {
    const server = fakeApi(reply);
    configureDemoBackend(server.api);
    await hydrateDemo();
    return server;
  }

  it("ignores a reply older than a snapshot the stream already delivered", async () => {
    const reply = deferred<Snapshot>();
    const server = await streaming(() => reply.promise);

    act(() => useDemo.getState().approve("CR-24811"));
    act(() => server.push(version(5), 5));
    await act(async () => reply.resolve({ data: version(4), revision: 4 }));

    expect(useDemo.getState().data).toEqual(version(5));
  });

  it("adopts a reply newer than the stream's last snapshot", async () => {
    const server = await streaming(async () => ({
      data: version(6),
      revision: 6,
    }));
    act(() => server.push(version(5), 5));

    await act(async () => useDemo.getState().approve("CR-24811"));

    expect(useDemo.getState().data).toEqual(version(6));
  });

  it("ignores a snapshot with the revision it already has", async () => {
    const server = await streaming(async () => ({
      data: version(6),
      revision: 6,
    }));
    await act(async () => useDemo.getState().approve("CR-24811"));
    act(() => server.push(version(66), 6));

    expect(useDemo.getState().data).toEqual(version(6));
  });

  it("adopts a snapshot with no revision but still refuses older revisions after it", async () => {
    const server = await streaming(async () => unversioned(version(0)));
    act(() => server.push(version(5), 5));

    await act(async () => useDemo.getState().approve("CR-24811"));
    expect(useDemo.getState().data).toEqual(version(0));

    act(() => server.push(version(4), 4));
    expect(useDemo.getState().data).toEqual(version(0));
    act(() => server.push(version(7), 7));
    expect(useDemo.getState().data).toEqual(version(7));
  });

  it("starts over with a new backend", async () => {
    const first = await streaming(async () => unversioned(SERVER));
    act(() => first.push(version(9), 9));

    const second = fakeApi(async () => unversioned(SERVER));
    configureDemoBackend(second.api);
    await hydrateDemo();
    act(() => second.push(version(1), 1));

    expect(useDemo.getState().data).toEqual(version(1));
  });

  it("ignores a reply from a backend that has since been switched off", async () => {
    const reply = deferred<Snapshot>();
    await streaming(() => reply.promise);
    act(() => useDemo.getState().approve("CR-24811"));
    const before = useDemo.getState().data;

    configureDemoBackend(undefined);
    await act(async () => reply.resolve({ data: version(3), revision: 3 }));

    expect(useDemo.getState().data).toBe(before);
  });

  it("trusts the first snapshot after a reconnect, even with a lower revision (the server restarted)", async () => {
    const server = await streaming(async () => unversioned(SERVER));
    act(() => server.push(version(40), 40));

    act(() => server.fail());
    act(() => server.push(version(1), 1));
    expect(useDemo.getState().data).toEqual(version(1));

    act(() => server.push(version(2), 2));
    expect(useDemo.getState().data).toEqual(version(2));
  });
});

describe("demo store, remote mode: feedback", () => {
  it("reports a failure with a translated message and keeps the server's detail for the console", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    document.documentElement.lang = "ar";
    configureDemoBackend(
      fakeApi(async () => {
        throw new DemoApiError("Unknown case: CR-1", 404);
      }).api,
    );

    await act(async () => useDemo.getState().approve("CR-1"));

    expect(toast.error).toHaveBeenCalledTimes(1);
    const [shown] = vi.mocked(toast.error).mock.calls[0];
    expect(shown).toBe(
      "هذا العنصر لم يعد موجودًا. حدّث الصفحة لعرض آخر المستجدات.",
    );
    expect(String(error.mock.calls.flat().join(" "))).toContain(
      "Unknown case: CR-1",
    );
  });

  it("runs the success callback only once the server confirms", async () => {
    const reply = deferred<Snapshot>();
    configureDemoBackend(fakeApi(() => reply.promise).api);
    const applied = vi.fn();
    const failed = vi.fn();

    whenApplied(useDemo.getState().approve("CR-24811"), applied, failed);
    await act(async () => {});
    expect(applied).not.toHaveBeenCalled();

    await act(async () => reply.resolve(unversioned(SERVER)));
    expect(applied).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it("runs the failure callback, not the success one, when the server refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    configureDemoBackend(
      fakeApi(async () => {
        throw new DemoApiError("Case already decided", 409);
      }).api,
    );
    const applied = vi.fn();
    const failed = vi.fn();

    whenApplied(useDemo.getState().approve("CR-24811"), applied, failed);
    await act(async () => {});

    expect(applied).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it("runs the success callback when the reply is stale but the server applied the command", async () => {
    const reply = deferred<Snapshot>();
    const server = fakeApi(() => reply.promise);
    configureDemoBackend(server.api);
    await hydrateDemo();
    const applied = vi.fn();

    whenApplied(useDemo.getState().approve("CR-24811"), applied);
    act(() => server.push(version(5), 5));
    await act(async () => reply.resolve({ data: version(4), revision: 4 }));

    expect(applied).toHaveBeenCalledTimes(1);
  });
});

describe("demo store, remote mode: connection", () => {
  const RECONNECTING = "Reconnecting to the server…";
  /** How long the stream may be down before the store says so. */
  const GRACE_MS = 5_000;

  async function overTheWire() {
    FakeEventSource.reset();
    configureDemoBackend(
      createDemoApi("http://api.test", { EventSource: asEventSource }),
    );
    await hydrateDemo();
    const es = FakeEventSource.last!;
    act(() => es.emit("snapshot", JSON.stringify(SERVER), "1"));
    return es;
  }

  it("rides out the server's routine stream rollover without a notice or an error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();

    // The server ends each stream after a few minutes and the browser reconnects about 2s later.
    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    act(() => es.emit("snapshot", JSON.stringify(version(2)), "2"));
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS * 2));

    expect(toast).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(useDemo.getState().data).toEqual(version(2));
  });

  it("shows one calm reconnecting notice once the stream stays down, and clears it on the next snapshot", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();

    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS - 1));
    expect(toast).not.toHaveBeenCalled();
    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(1));
    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS * 2));

    expect(toast).toHaveBeenCalledTimes(1);
    const [message, options] = vi.mocked(toast).mock.calls[0];
    expect(message).toBe(RECONNECTING);
    expect(options).toMatchObject({ duration: Infinity });
    expect(toast.error).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);

    act(() => es.emit("snapshot", JSON.stringify(version(2)), "2"));
    expect(toast.dismiss).toHaveBeenCalledWith(options?.id);
    expect(useDemo.getState().data).toEqual(version(2));
  });

  it("says it again if the stream drops a second time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();

    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS));
    act(() => es.emit("snapshot", JSON.stringify(SERVER), "2"));
    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS));

    expect(toast).toHaveBeenCalledTimes(2);
  });

  it("does not claim to reconnect over one unreadable snapshot", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();
    act(() => es.emit("snapshot", "{not json", "2"));
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS));
    expect(toast).not.toHaveBeenCalled();
  });

  it("clears the notice when the backend is switched off", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();
    act(() => es.fail());
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS));
    expect(toast).toHaveBeenCalledTimes(1);
    const [, options] = vi.mocked(toast).mock.calls[0];

    configureDemoBackend(undefined);

    expect(toast.dismiss).toHaveBeenCalledWith(options?.id);
  });

  it("raises no late notice for a backend that was switched off while it was down", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const es = await overTheWire();
    act(() => es.fail());

    configureDemoBackend(undefined);
    await act(() => vi.advanceTimersByTimeAsync(GRACE_MS * 2));

    expect(toast).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("demo store, remote mode: the customer's chat", () => {
  const VIEW = { ...SERVER, customers: {}, demoStartedAt: 42 };

  it("follows the customer's own stream, not the whole demo", async () => {
    const staff = fakeApi(async () => unversioned(SERVER));
    const customer = fakeApi(async () => unversioned(VIEW));
    configureDemoBackend(staff.api, customer.api);

    await hydrateDemo("customer");

    expect(customer.subscribed).toBe(true);
    expect(staff.subscribed).toBe(false);
    act(() => customer.push(VIEW, 1));
    expect(useDemo.getState().data).toBe(VIEW);
    expect(useDemo.getState().ready).toBe(true);
  });

  it("sends the chat's commands to the customer's endpoint and adopts its reply", async () => {
    const staff = fakeApi(async () => unversioned(SERVER));
    const customer = fakeApi(async () => ({ data: VIEW, revision: 5 }));
    configureDemoBackend(staff.api, customer.api);
    await hydrateDemo("customer");

    act(() => {
      useDemo
        .getState()
        .chatAppend([{ from: "customer", text: "hi" }], { replyTo: "m1" });
    });
    await act(async () => {});

    expect(customer.sent).toEqual([
      {
        type: "chatAppend",
        messages: [{ from: "customer", text: "hi" }],
        replyTo: "m1",
      },
    ]);
    expect(staff.sent).toEqual([]);
    expect(useDemo.getState().data).toBe(VIEW);
  });

  it("sends the presenter's commands to the staff API but keeps the whole demo out of the chat", async () => {
    const staff = fakeApi(async () => ({ data: SERVER, revision: 9 }));
    const customer = fakeApi(async () => unversioned(VIEW));
    configureDemoBackend(staff.api, customer.api);
    await hydrateDemo("customer");
    act(() => customer.push(VIEW, 1));

    let ok: boolean | undefined;
    act(() => {
      void useDemo
        .getState()
        .trigger(5)
        ?.then((r) => (ok = r));
    });
    await act(async () => {});

    expect(staff.sent).toEqual([{ type: "trigger", scenarioId: 5 }]);
    expect(ok).toBe(true);
    expect(useDemo.getState().data).toBe(VIEW);
  });

  it("switches streams when the page changes audience", async () => {
    const staff = fakeApi(async () => unversioned(SERVER));
    const customer = fakeApi(async () => unversioned(VIEW));
    configureDemoBackend(staff.api, customer.api);

    await hydrateDemo("customer");
    act(() => customer.push(VIEW, 7));
    await hydrateDemo("staff");

    expect(customer.unsubscribe).toHaveBeenCalledTimes(1);
    expect(staff.subscribed).toBe(true);
    // The staff stream counts revisions the same way, but starts fresh: a lower one is taken.
    act(() => staff.push(SERVER, 3));
    expect(useDemo.getState().data).toBe(SERVER);
  });
});

describe("demo store, remote mode: hidden tabs", () => {
  const setHidden = (hidden: boolean) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  afterEach(() => setHidden(false));

  it("lets go of the stream while the tab is hidden and follows it again when shown", async () => {
    // Browsers allow six connections per host: a stream held by every background tab would
    // leave none for the visible tab's commands.
    const server = fakeApi(async () => unversioned(SERVER));
    configureDemoBackend(server.api);
    await hydrateDemo();
    act(() => server.push(SERVER, 4));

    setHidden(true);
    expect(server.unsubscribe).toHaveBeenCalledTimes(1);
    expect(useDemo.getState().ready).toBe(true);

    setHidden(false);
    const next = { ...SERVER, agentAuto: false };
    act(() => server.push(next, 2));
    expect(useDemo.getState().data).toBe(next);
  });
});
