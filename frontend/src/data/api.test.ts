import { afterEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl, createDemoApi } from "./api";
import type { Command } from "./commands";
import { createInitialData } from "./engine";

const SNAPSHOT = createInitialData(1_000);

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Stands in for the browser's EventSource: records what was opened and lets a test push events. */
class FakeEventSource {
  static last: FakeEventSource | undefined;
  readonly listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  onerror: ((e: Event) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data: string) {
    for (const fn of this.listeners.get(type) ?? [])
      fn(new MessageEvent(type, { data }));
  }
}

const asEventSource = FakeEventSource as unknown as typeof EventSource;

describe("createDemoApi().send", () => {
  it("POSTs the command as JSON and resolves with the returned snapshot", async () => {
    const fetch = vi.fn(async () => jsonResponse(200, SNAPSHOT));
    const api = createDemoApi("http://api.test", { fetch });
    const cmd: Command = { type: "approve", caseId: "CR-24811" };

    await expect(api.send(cmd)).resolves.toEqual(SNAPSHOT);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api.test/api/commands");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(JSON.parse(String(init.body))).toEqual(cmd);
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
