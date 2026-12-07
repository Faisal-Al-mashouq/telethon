import { describe, expect, it, vi } from "vitest";
import { fetchL1Run, parseL1Run, visibleCalls, type L1Run } from "./l1Run";

const BASE = "http://api.test/";

const call = (n: number, atMs: number) => ({
  id: `call-${n}`,
  tool: "logfire.query_traces",
  args: { order: "ORD-77812" },
  ref: "trace:4f9c2e7a1b0d8e63",
  finding: "6 spans, 1 failing: smdp.authenticate_client on nova-smdp",
  signal: true,
  atMs,
});

const run: L1Run = {
  caseId: "CR-1",
  scenarioId: 5,
  mode: "model",
  model: "openai/gpt-oss-120b",
  status: "done",
  calls: [call(1, 750), call(2, 2250)],
  verdict: {
    owner: "aggregator",
    aggregatorId: "nova",
    confidence: 0.92,
    summary: "Nova's SM-DP+ is rejecting eSIM profile downloads",
    evidence: ["trace:4f9c2e7a1b0d8e63"],
    gated: false,
    matchesCase: true,
  },
};

describe("parseL1Run", () => {
  it("takes the backend's investigation", () => {
    expect(parseL1Run(run)).toEqual(run);
  });

  it("takes a run still in progress, with no verdict yet", () => {
    const running = { ...run, status: "running", verdict: undefined };
    expect(parseL1Run(running)).toEqual(running);
  });

  it("refuses anything else", () => {
    expect(parseL1Run(null)).toBeNull();
    expect(parseL1Run({ ...run, status: "lost" })).toBeNull();
    expect(parseL1Run({ ...run, calls: [{ tool: 1 }] })).toBeNull();
    expect(parseL1Run({ ...run, calls: "x" })).toBeNull();
  });
});

describe("visibleCalls", () => {
  it("shows a call once the engine's clock reaches it", () => {
    expect(visibleCalls(run, 0)).toHaveLength(0);
    expect(visibleCalls(run, 1000)).toHaveLength(1);
    expect(visibleCalls(run, 5000)).toHaveLength(2);
  });
});

describe("fetchL1Run", () => {
  it("reads the case's investigation from the backend", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(run)));
    expect(await fetchL1Run("CR-1", { baseUrl: BASE, fetch })).toEqual(run);
    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/api/cases/CR-1/investigation",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("is null without a backend, on an error, or on a bad answer", async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify(run)));
    expect(await fetchL1Run("CR-1", { baseUrl: undefined, fetch: ok })).toBe(
      null,
    );
    expect(ok).not.toHaveBeenCalled();
    const failing = vi.fn(async () => new Response("no", { status: 404 }));
    expect(await fetchL1Run("CR-1", { baseUrl: BASE, fetch: failing })).toBe(
      null,
    );
    const down = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await fetchL1Run("CR-1", { baseUrl: BASE, fetch: down })).toBe(null);
  });

  it("escapes the case id", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(JSON.stringify(run)),
    );
    await fetchL1Run("CR 1/x", { baseUrl: BASE, fetch });
    expect(fetch.mock.calls[0][0]).toBe(
      "http://api.test/api/cases/CR%201%2Fx/investigation",
    );
  });
});
