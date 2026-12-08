import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";
import {
  esimAwaitingSnapshot,
  esimRunning,
  fullDemoSnapshot,
  nextSnapshot,
  openingSnapshot,
} from "@/test/sentinelFixture";
import { createSentinelApi } from "./sentinelApi";
import type { SentinelSnapshot } from "./types";
import {
  configureSentinelBackend,
  useSentinel,
  useSentinelStream,
} from "./useSentinel";

vi.mock("sonner", () => ({
  toast: { message: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

const fetch = vi.fn<typeof globalThis.fetch>();

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function connect() {
  configureSentinelBackend(
    createSentinelApi("http://api.test", {
      fetch,
      EventSource: asEventSource,
    }),
  );
  return renderHook(() => useSentinelStream());
}

function push(snapshot: SentinelSnapshot) {
  act(() => FakeEventSource.last?.emit("snapshot", JSON.stringify(snapshot)));
}

let visibility: DocumentVisibilityState = "visible";
Object.defineProperty(document, "visibilityState", {
  configurable: true,
  get: () => visibility,
});
function setVisibility(v: DocumentVisibilityState) {
  visibility = v;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  FakeEventSource.reset();
  fetch.mockReset();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.message).mockClear();
  visibility = "visible";
});
afterEach(() => {
  configureSentinelBackend(undefined);
  vi.useRealTimers();
});

describe("useSentinel without a backend", () => {
  it("is disabled and opens nothing", () => {
    configureSentinelBackend(undefined);
    renderHook(() => useSentinelStream());
    expect(useSentinel.getState().connection).toBe("disabled");
    expect(FakeEventSource.opened).toHaveLength(0);
  });
});

describe("useSentinel stream", () => {
  it("connects on mount and takes each snapshot whole", () => {
    connect();
    expect(useSentinel.getState().connection).toBe("connecting");
    push(openingSnapshot);
    expect(useSentinel.getState()).toMatchObject({
      snapshot: openingSnapshot,
      connection: "live",
    });
    push(esimAwaitingSnapshot);
    expect(useSentinel.getState().snapshot?.revision).toBe(412);
  });

  it("ignores a snapshot older than the one shown", () => {
    connect();
    push(esimAwaitingSnapshot);
    push({ ...openingSnapshot, revision: 400 });
    expect(useSentinel.getState().snapshot?.revision).toBe(412);
  });

  it("trusts the first snapshot after a reconnect, even with a lower revision", () => {
    connect();
    push(esimAwaitingSnapshot);
    act(() => FakeEventSource.last?.fail(0));
    push({ ...openingSnapshot, revision: 2 });
    expect(useSentinel.getState().snapshot?.revision).toBe(2);
    push({ ...openingSnapshot, revision: 1 });
    expect(useSentinel.getState().snapshot?.revision).toBe(2);
  });

  it("doesn't change state for discrete events", () => {
    connect();
    push(esimAwaitingSnapshot);
    const before = useSentinel.getState();
    act(() =>
      FakeEventSource.last?.emit(
        "case.verified",
        JSON.stringify({ incidentId: "inc_002", count: 57, at: 1 }),
      ),
    );
    expect(useSentinel.getState().snapshot).toBe(before.snapshot);
  });

  it("says reconnecting only after 4 s without a snapshot", () => {
    vi.useFakeTimers();
    connect();
    push(openingSnapshot);
    act(() => FakeEventSource.last?.fail(0));
    act(() => vi.advanceTimersByTime(3_999));
    expect(useSentinel.getState().connection).toBe("live");
    act(() => vi.advanceTimersByTime(1));
    expect(useSentinel.getState().connection).toBe("reconnecting");
    push(nextSnapshot(openingSnapshot));
    expect(useSentinel.getState().connection).toBe("live");
  });

  it("doesn't flash reconnecting on a routine rollover", () => {
    vi.useFakeTimers();
    connect();
    push(openingSnapshot);
    act(() => FakeEventSource.last?.fail(0));
    act(() => vi.advanceTimersByTime(2_000));
    push(nextSnapshot(openingSnapshot));
    act(() => vi.advanceTimersByTime(10_000));
    expect(useSentinel.getState().connection).toBe("live");
  });

  it("closes the stream while the tab is hidden and reopens it when shown", () => {
    connect();
    push(esimAwaitingSnapshot);
    const first = FakeEventSource.last;
    setVisibility("hidden");
    expect(first?.closed).toBe(true);
    setVisibility("visible");
    expect(FakeEventSource.opened).toHaveLength(2);
    // The reopened stream's first snapshot is taken even if the server counted again.
    push({ ...openingSnapshot, revision: 5 });
    expect(useSentinel.getState().snapshot?.revision).toBe(5);
  });

  it("closes the stream on unmount", () => {
    const { unmount } = connect();
    unmount();
    expect(FakeEventSource.last?.closed).toBe(true);
  });
});

describe("useSentinel selection", () => {
  it("doesn't pick an incident on the first snapshot after mount", () => {
    connect();
    push(esimAwaitingSnapshot);
    expect(useSentinel.getState().selectedIncidentId).toBeUndefined();
  });

  it("selects a newly published incident on its own", () => {
    connect();
    push(esimAwaitingSnapshot);
    act(() => useSentinel.getState().select("inc_001"));
    push(fullDemoSnapshot);
    expect(useSentinel.getState().selectedIncidentId).toBe("inc_003");
  });

  it("keeps a click while no new incident appears", () => {
    connect();
    push(esimAwaitingSnapshot);
    act(() => useSentinel.getState().select("inc_001"));
    push(nextSnapshot(esimAwaitingSnapshot));
    expect(useSentinel.getState().selectedIncidentId).toBe("inc_001");
  });

  it("announces a new incident and a finished fix, politely", () => {
    connect();
    push({ ...esimAwaitingSnapshot, incidents: [esimRunning] });
    expect(useSentinel.getState().announcement).toBeUndefined();
    push(fullDemoSnapshot);
    expect(useSentinel.getState().announcement).toMatchObject({
      kind: "opened",
      incidentId: "inc_003",
    });
    const [silent, , payment] = fullDemoSnapshot.incidents;
    push(
      nextSnapshot(fullDemoSnapshot, {
        incidents: [silent, esimRunning, payment],
      }),
    );
    push({ ...fullDemoSnapshot, revision: 600 });
    expect(useSentinel.getState().announcement).toMatchObject({
      kind: "done",
      incidentId: "inc_002",
    });
  });
});

describe("useSentinel.approve", () => {
  it("approves as the signed-in reviewer and stays busy until the snapshot moves on", async () => {
    fetch.mockResolvedValue(json(202, esimRunning));
    connect();
    push(esimAwaitingSnapshot);
    await act(() => useSentinel.getState().approve("inc_002"));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      approvedBy: "layla",
    });
    expect(useSentinel.getState().busy.inc_002).toBe(true);
    push(nextSnapshot(esimAwaitingSnapshot));
    expect(useSentinel.getState().busy.inc_002).toBe(true);
    push(
      nextSnapshot(esimAwaitingSnapshot, {
        revision: 500,
        incidents: [esimRunning],
      }),
    );
    expect(useSentinel.getState().busy.inc_002).toBeFalsy();
  });

  it("sends one request however often it is clicked", async () => {
    fetch.mockResolvedValue(json(202, esimRunning));
    connect();
    push(esimAwaitingSnapshot);
    await act(async () => {
      void useSentinel.getState().approve("inc_002");
      void useSentinel.getState().approve("inc_002");
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("lets go of busy after 10 s if the snapshot never moves", async () => {
    vi.useFakeTimers();
    fetch.mockResolvedValue(json(202, esimRunning));
    connect();
    push(esimAwaitingSnapshot);
    await act(() => useSentinel.getState().approve("inc_002"));
    act(() => vi.advanceTimersByTime(10_000));
    expect(useSentinel.getState().busy.inc_002).toBeFalsy();
  });

  it("treats a 409 without a code as already approved", async () => {
    fetch.mockResolvedValue(json(409, { detail: "Already running" }));
    connect();
    push(esimAwaitingSnapshot);
    await act(() => useSentinel.getState().approve("inc_002"));
    expect(useSentinel.getState().busy.inc_002).toBeFalsy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("explains a kill switch refusal", async () => {
    document.documentElement.lang = "en";
    fetch.mockResolvedValue(
      json(409, { detail: "PB-03 stopped", code: "kill_switch" }),
    );
    connect();
    push(esimAwaitingSnapshot);
    await act(() => useSentinel.getState().approve("inc_002"));
    expect(toast.error).toHaveBeenCalledWith(
      "A playbook in this plan is stopped. Turn it back on to approve.",
      expect.anything(),
    );
    expect(useSentinel.getState().busy.inc_002).toBeFalsy();
  });
});

describe("useSentinel.setPlaybook", () => {
  it("throws the kill switch and says so", async () => {
    document.documentElement.lang = "en";
    fetch.mockResolvedValue(json(200, { id: "PB-03", enabled: false }));
    connect();
    push(esimAwaitingSnapshot);
    await act(() => useSentinel.getState().setPlaybook("PB-03", false));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      enabled: false,
    });
    expect(toast.message).toHaveBeenCalledWith("PB-03 stopped");
    expect(useSentinel.getState().busy["playbook:PB-03"]).toBeFalsy();
  });
});

describe("useSentinel.reset", () => {
  it("takes the fresh snapshot and clears selection and busy", async () => {
    connect();
    push(fullDemoSnapshot);
    act(() => useSentinel.getState().select("inc_001"));
    useSentinel.setState({ busy: { inc_002: true } });
    fetch.mockResolvedValue(json(200, { ...openingSnapshot, revision: 700 }));
    await act(() => useSentinel.getState().reset());
    expect(useSentinel.getState()).toMatchObject({
      selectedIncidentId: undefined,
      busy: {},
      announcement: undefined,
    });
    expect(useSentinel.getState().snapshot?.revision).toBe(700);
  });
});

describe("useSentinel.inject", () => {
  it("plants a defect and answers with how many events went in", async () => {
    fetch.mockResolvedValue(
      json(202, { defect: "payment", events: 194, at: 1 }),
    );
    connect();
    push(openingSnapshot);
    const reply = await act(() => useSentinel.getState().inject("payment"));
    expect(reply).toEqual({ defect: "payment", events: 194, at: 1 });
    expect(useSentinel.getState().busy["inject:payment"]).toBeFalsy();
  });

  it("does nothing without a backend", async () => {
    configureSentinelBackend(undefined);
    await expect(
      useSentinel.getState().inject("payment"),
    ).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});
