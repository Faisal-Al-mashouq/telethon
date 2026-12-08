import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoApiError } from "@/data/api";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";
import {
  esimIncident,
  esimAwaitingSnapshot,
  openingSnapshot,
  playbooks,
} from "@/test/sentinelFixture";
import { createSentinelApi } from "./sentinelApi";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function call(fetch: ReturnType<typeof vi.fn>, n = 0) {
  const [url, init] = fetch.mock.calls[n] as unknown as [string, RequestInit];
  return {
    url,
    method: init?.method ?? "GET",
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

beforeEach(() => FakeEventSource.reset());

describe("createSentinelApi requests", () => {
  it("reads the whole state", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, openingSnapshot));
    const api = createSentinelApi("http://api.test/", { fetch });
    await expect(api.state()).resolves.toEqual(openingSnapshot);
    expect(call(fetch)).toEqual({
      url: "http://api.test/api/sentinel/state",
      method: "GET",
      body: undefined,
    });
  });

  it("plants a defect", async () => {
    const reply = { defect: "esim", events: 2500, at: 1 };
    const fetch = vi.fn(async () => jsonResponse(202, reply));
    const api = createSentinelApi("http://api.test", { fetch });
    await expect(api.inject("esim")).resolves.toEqual(reply);
    expect(call(fetch)).toEqual({
      url: "http://api.test/api/sentinel/demo/inject",
      method: "POST",
      body: { defect: "esim" },
    });
  });

  it("resets and answers with the fresh snapshot", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, openingSnapshot));
    const api = createSentinelApi("http://api.test", { fetch });
    await expect(api.reset()).resolves.toEqual(openingSnapshot);
    expect(call(fetch).url).toBe("http://api.test/api/sentinel/demo/reset");
    expect(call(fetch).method).toBe("POST");
  });

  it("approves an incident's plan in a person's name", async () => {
    const fetch = vi.fn(async () => jsonResponse(202, esimIncident));
    const api = createSentinelApi("http://api.test", { fetch });
    await api.approve("inc_002", "layla");
    expect(call(fetch)).toEqual({
      url: "http://api.test/api/sentinel/incidents/inc_002/playbook",
      method: "POST",
      body: { approvedBy: "layla" },
    });
  });

  it("throws and clears a playbook's kill switch", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(200, { ...playbooks[2], enabled: false }),
    );
    const api = createSentinelApi("http://api.test", { fetch });
    await api.setPlaybook("PB-03", false);
    expect(call(fetch)).toEqual({
      url: "http://api.test/api/sentinel/playbooks/PB-03/kill-switch",
      method: "POST",
      body: { enabled: false },
    });
  });

  it("rejects a pre-case as a false alarm", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, {}));
    const api = createSentinelApi("http://api.test", { fetch });
    await api.reject("pc_00001", "layla");
    expect(call(fetch)).toEqual({
      url: "http://api.test/api/sentinel/precases/pc_00001/reject",
      method: "POST",
      body: { by: "layla" },
    });
  });

  it("fails with the server's status and code", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(409, { detail: "PB-03 is stopped", code: "kill_switch" }),
    );
    const api = createSentinelApi("http://api.test", { fetch });
    const err = await api.approve("inc_002", "layla").catch((e) => e);
    expect(err).toBeInstanceOf(DemoApiError);
    expect(err).toMatchObject({
      status: 409,
      code: "kill_switch",
      message: "PB-03 is stopped",
    });
  });

  it("fails with status 0 when the server can't be reached", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const api = createSentinelApi("http://api.test", { fetch });
    const err = await api.state().catch((e) => e);
    expect(err).toMatchObject({ status: 0, timedOut: false });
  });

  it("gives up, marked as timed out, when the server doesn't answer", async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      );
      const api = createSentinelApi("http://api.test", {
        fetch,
        timeoutMs: 2_000,
      });
      const settled = api.reset().catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(await settled).toMatchObject({ status: 0, timedOut: true });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("createSentinelApi().subscribe", () => {
  afterEach(() => vi.useRealTimers());

  const open = () => {
    const onSnapshot = vi.fn();
    const onNotice = vi.fn();
    const onError = vi.fn();
    const api = createSentinelApi("http://api.test", {
      EventSource: asEventSource,
    });
    const close = api.subscribe(onSnapshot, onNotice, onError);
    return { onSnapshot, onNotice, onError, close };
  };

  it("follows the Sentinel stream and hands over each snapshot", () => {
    const { onSnapshot } = open();
    expect(FakeEventSource.last?.url).toBe(
      "http://api.test/api/sentinel/stream",
    );
    FakeEventSource.last?.emit(
      "snapshot",
      JSON.stringify(esimAwaitingSnapshot),
      "412",
    );
    expect(onSnapshot).toHaveBeenCalledWith(esimAwaitingSnapshot);
  });

  it("names each discrete event by its SSE event type", () => {
    const { onNotice, onSnapshot } = open();
    FakeEventSource.last?.emit(
      "incident.opened",
      JSON.stringify({ incidentId: "inc_002", ruleId: "INV-04", at: 5 }),
    );
    FakeEventSource.last?.emit(
      "case.verified",
      JSON.stringify({ incidentId: "inc_002", count: 57, at: 6 }),
    );
    expect(onNotice).toHaveBeenNthCalledWith(1, {
      type: "incident.opened",
      incidentId: "inc_002",
      ruleId: "INV-04",
      at: 5,
    });
    expect(onNotice).toHaveBeenNthCalledWith(2, {
      type: "case.verified",
      incidentId: "inc_002",
      count: 57,
      at: 6,
    });
    expect(onSnapshot).not.toHaveBeenCalled();
  });

  it("reports an unreadable snapshot without dropping the stream", () => {
    const { onSnapshot, onError } = open();
    FakeEventSource.last?.emit("snapshot", "{not json");
    expect(onSnapshot).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.anything(), false);
    expect(FakeEventSource.last?.closed).toBe(false);
  });

  it("leaves retrying to the browser while it is still trying", () => {
    vi.useFakeTimers();
    const { onError } = open();
    FakeEventSource.last?.fail(0);
    expect(onError).toHaveBeenCalledWith(expect.anything(), true);
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it("reopens with a growing delay once the browser gives up", () => {
    vi.useFakeTimers();
    open();
    FakeEventSource.last?.fail(2);
    vi.advanceTimersByTime(999);
    expect(FakeEventSource.opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeEventSource.opened).toHaveLength(2);
    FakeEventSource.last?.fail(2);
    vi.advanceTimersByTime(1_999);
    expect(FakeEventSource.opened).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeEventSource.opened).toHaveLength(3);
  });

  it("closes for good, cancelling a pending reconnect", () => {
    vi.useFakeTimers();
    const { close } = open();
    const first = FakeEventSource.last;
    first?.fail(2);
    close();
    vi.advanceTimersByTime(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(first?.closed).toBe(true);
  });
});
