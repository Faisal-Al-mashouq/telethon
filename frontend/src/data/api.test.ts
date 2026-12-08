import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoApiError, apiBaseUrl, createDemoApi, parseRevision } from "./api";
import type { Command } from "./commands";
import { createInitialData } from "./engine";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";

const SNAPSHOT = createInitialData(1_000);

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("createDemoApi().send", () => {
  it("POSTs the command as JSON and resolves with the returned snapshot and its revision", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(200, SNAPSHOT, { "X-State-Revision": "7" }),
    );
    const api = createDemoApi("http://api.test", { fetch });
    const cmd: Command = { type: "approve", caseId: "CR-24811" };

    await expect(api.send(cmd)).resolves.toEqual({
      data: SNAPSHOT,
      revision: 7,
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/commands");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(String(init.body))).toEqual(cmd);
  });

  it("resolves with an unknown revision when the header is missing or invalid", async () => {
    const cases: Record<string, string>[] = [
      {},
      { "X-State-Revision": "soon" },
    ];
    for (const headers of cases) {
      const fetch = vi.fn(async () => jsonResponse(200, SNAPSHOT, headers));
      const reply = await createDemoApi("http://api.test", { fetch }).send({
        type: "reset",
      });
      expect(reply).toEqual({ data: SNAPSHOT, revision: undefined });
    }
  });

  it("rejects with status 0 when the server can't be reached", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const err = await createDemoApi("http://api.test", { fetch })
      .send({ type: "reset" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DemoApiError);
    expect(err).toMatchObject({ status: 0, timedOut: false });
  });

  it("gives up with status 0, marked as timed out, when the server doesn't answer in time", async () => {
    vi.useFakeTimers();
    try {
      // A server that never answers; only the abort signal ends the request.
      const fetch = vi.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      );
      const api = createDemoApi("http://api.test", { fetch, timeoutMs: 5_000 });
      const settled = api.send({ type: "reset" }).catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(5_000);
      const err = await settled;
      expect(err).toBeInstanceOf(DemoApiError);
      // The request may still have reached the server, unlike one that never got through.
      expect(err).toMatchObject({ status: 0, timedOut: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not double the slash when the base URL ends with one", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, SNAPSHOT));
    await createDemoApi("http://api.test/", { fetch }).send({ type: "reset" });
    expect(fetch.mock.calls[0]).toContain("http://api.test/api/commands");
  });

  it("rejects with the server's detail on a non-2xx response", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(404, { detail: "Unknown case: CR-1" }),
    );
    const api = createDemoApi("http://api.test", { fetch });
    await expect(api.send({ type: "reveal", caseId: "CR-1" })).rejects.toThrow(
      "Unknown case: CR-1",
    );
  });

  it("keeps the server's error code so the page can say what to do", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(409, { detail: "The demo is full", code: "demo_full" }),
    );
    const api = createDemoApi("http://api.test", { fetch });
    const err = await api
      .send({ type: "spawn", count: 50, scenarioId: 5 })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 409, code: "demo_full" });
  });

  it("rejects with a readable message for a validation error", async () => {
    const fetch = vi.fn(async () =>
      jsonResponse(422, {
        detail: [{ loc: ["body", "reason"], msg: "String too short" }],
      }),
    );
    const api = createDemoApi("http://api.test", { fetch });
    const err = await api
      .send({ type: "reject", caseId: "CR-24811", reason: "" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain("String too short");
    expect(err).toMatchObject({ status: 422 });
  });

  it("rejects with the status when the error body is not JSON", async () => {
    const fetch = vi.fn(
      async () => new Response("Bad gateway", { status: 502 }),
    );
    const api = createDemoApi("http://api.test", { fetch });
    await expect(api.send({ type: "reset" })).rejects.toThrow("502");
  });
});

describe("createDemoApi().subscribe", () => {
  it("opens the stream and passes each snapshot event to onData", () => {
    const api = createDemoApi("http://api.test/", {
      EventSource: asEventSource,
    });
    const onData = vi.fn();
    api.subscribe(onData);

    const es = FakeEventSource.last!;
    expect(es.url).toBe("http://api.test/api/stream");
    es.emit("snapshot", JSON.stringify(SNAPSHOT));
    es.emit("snapshot", JSON.stringify({ ...SNAPSHOT, agentAuto: false }));

    expect(onData).toHaveBeenCalledTimes(2);
    expect(onData.mock.calls[0][0]).toEqual(SNAPSHOT);
    expect(onData.mock.calls[1][0]).toMatchObject({ agentAuto: false });
  });

  it("passes each snapshot's event id as its revision", () => {
    const api = createDemoApi("http://api.test", {
      EventSource: asEventSource,
    });
    const onData = vi.fn();
    api.subscribe(onData);

    const es = FakeEventSource.last!;
    es.emit("snapshot", JSON.stringify(SNAPSHOT), "41");
    es.emit("snapshot", JSON.stringify(SNAPSHOT));

    expect(onData.mock.calls[0][1]).toBe(41);
    expect(onData.mock.calls[1][1]).toBeUndefined();
  });

  it("reports a malformed snapshot and stream errors to onError", () => {
    const api = createDemoApi("http://api.test", {
      EventSource: asEventSource,
    });
    const onData = vi.fn();
    const onError = vi.fn();
    api.subscribe(onData, onError);

    const es = FakeEventSource.last!;
    es.emit("snapshot", "{not json");
    es.onerror?.(new Event("error"));

    expect(onData).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(2);
    // Only the second means the connection was lost.
    expect(onError.mock.calls[0][1]).toBe(false);
    expect(onError.mock.calls[1][1]).toBe(true);
  });

  it("closes the stream when unsubscribed", () => {
    const api = createDemoApi("http://api.test", {
      EventSource: asEventSource,
    });
    const unsubscribe = api.subscribe(vi.fn());
    const es = FakeEventSource.last!;
    expect(es.closed).toBe(false);
    unsubscribe();
    expect(es.closed).toBe(true);
  });
});

describe("createDemoApi().subscribe, reconnecting", () => {
  afterEach(() => vi.useRealTimers());

  function openStream() {
    vi.useFakeTimers();
    FakeEventSource.reset();
    const api = createDemoApi("http://api.test", {
      EventSource: asEventSource,
    });
    const onData = vi.fn();
    const onError = vi.fn();
    const unsubscribe = api.subscribe(onData, onError);
    return { onData, onError, unsubscribe };
  }

  it("leaves retrying to the browser while it is still reconnecting", async () => {
    openStream();
    FakeEventSource.last!.fail(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it("opens a new stream after a growing delay once the browser has given up", async () => {
    const { onData } = openStream();
    const first = FakeEventSource.last!;
    first.fail(2);
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeEventSource.opened).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(first.closed).toBe(true);

    // It fails again: the next wait is longer.
    FakeEventSource.last!.fail(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(FakeEventSource.opened).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeEventSource.opened).toHaveLength(3);

    // The new stream delivers to the same subscriber.
    FakeEventSource.last!.emit("snapshot", JSON.stringify(SNAPSHOT), "3");
    expect(onData).toHaveBeenCalledWith(SNAPSHOT, 3);
  });

  it("starts the delay over once a snapshot arrives", async () => {
    openStream();
    FakeEventSource.last!.fail(2);
    await vi.advanceTimersByTimeAsync(1_000);
    FakeEventSource.last!.emit("snapshot", JSON.stringify(SNAPSHOT), "1");
    FakeEventSource.last!.fail(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeEventSource.opened).toHaveLength(3);
  });

  it("never waits longer than 30 seconds", async () => {
    openStream();
    for (let i = 0; i < 10; i++) {
      FakeEventSource.last!.fail(2);
      await vi.advanceTimersByTimeAsync(30_000);
    }
    expect(FakeEventSource.opened).toHaveLength(11);
  });

  it("stops reconnecting once unsubscribed", async () => {
    const { unsubscribe } = openStream();
    FakeEventSource.last!.fail(2);
    unsubscribe();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });
});

describe("parseRevision", () => {
  it("reads a non-negative whole number", () => {
    expect(parseRevision("0")).toBe(0);
    expect(parseRevision(" 42 ")).toBe(42);
  });

  it("treats anything else as unknown", () => {
    for (const raw of [null, undefined, "", "abc", "-1", "1.5", "1e3", "12abc"])
      expect(parseRevision(raw)).toBeUndefined();
    expect(parseRevision(String(Number.MAX_SAFE_INTEGER + 2))).toBeUndefined();
  });
});

describe("apiBaseUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is undefined when the variable is unset or blank", () => {
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", "");
    expect(apiBaseUrl()).toBeUndefined();
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", "   ");
    expect(apiBaseUrl()).toBeUndefined();
  });

  it("returns the configured backend URL", () => {
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", " http://localhost:8000 ");
    expect(apiBaseUrl()).toBe("http://localhost:8000");
  });
});

describe("createDemoApi for the customer's chat", () => {
  it("sends commands to, and follows, the customer's own endpoints", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, SNAPSHOT));
    const api = createDemoApi("http://api.test/", {
      fetch,
      EventSource: asEventSource,
      audience: "customer",
    });

    await api.send({ type: "chatReset" });
    const close = api.subscribe(() => {});

    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://api.test/api/customer/commands");
    expect(FakeEventSource.last!.url).toBe(
      "http://api.test/api/customer/stream",
    );
    close();
  });
});
