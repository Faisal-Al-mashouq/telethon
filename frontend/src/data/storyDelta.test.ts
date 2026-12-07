import { describe, expect, it } from "vitest";
import { approve, createInitialData, triggerScenario } from "./engine";
import { CURRENT_REVIEWER } from "./fixtures";
import type { DemoData } from "./state";
import { applyDelta, diffData } from "./storyDelta";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

/** The way Python sees a delta: after a JSON round trip. */
const viaJson = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function expectSameMaps(a: DemoData, b: DemoData) {
  for (const key of [
    "customers",
    "orders",
    "cases",
    "incidents",
    "aggregatorCases",
  ] as const)
    expect(Object.keys(a[key]), key).toEqual(Object.keys(b[key]));
}

describe("diffData", () => {
  const prev = createInitialData(T0);

  it("is empty when nothing changed", () => {
    expect(diffData(prev, prev)).toEqual({});
    expect(diffData(prev, structuredClone(prev))).toEqual({});
  });

  it("sends only the added or changed entries of a record map", () => {
    const next = triggerScenario(prev, 5, T0);
    const delta = diffData(prev, next);
    expect(Object.keys(delta.records?.cases?.set ?? {})).toEqual(["CR-24831"]);
    expect(delta.records?.cases?.remove).toEqual([]);
    expect(Object.keys(delta.records?.customers?.set ?? {})).toEqual(["g000"]);
    expect(delta.replace).toEqual({ counters: next.counters });
  });

  it("replaces other top-level keys whole", () => {
    const next = { ...prev, agentAuto: false };
    expect(diffData(prev, next)).toEqual({ replace: { agentAuto: false } });
  });

  it("lists removed ids", () => {
    const next = structuredClone(prev);
    delete next.cases["CR-24811"];
    expect(diffData(prev, next).records?.cases).toEqual({
      set: {},
      remove: ["CR-24811"],
    });
  });

  it("replaces a map whole when most of it changed", () => {
    const next = createInitialData(T0 + 60_000);
    const delta = diffData(prev, next);
    expect(delta.records).toBeUndefined();
    expect(delta.replace?.cases).toEqual(next.cases);
  });

  it("ignores keys set to undefined, as JSON does", () => {
    const next = structuredClone(prev);
    next.cases["CR-24811"].verdictEditedBy = undefined;
    expect(diffData(prev, next)).toEqual({});
  });
});

describe("applyDelta", () => {
  const prev = createInitialData(T0);

  it("rebuilds the next state from a JSON round-tripped delta, map order included", () => {
    let next = triggerScenario(prev, 5, T0);
    next = triggerScenario(next, 5, T0 + 13_000);
    next = approve(next, "CR-24811", CURRENT_REVIEWER, T0 + 20_000);
    const rebuilt = applyDelta(viaJson(prev), viaJson(diffData(prev, next)));
    expect(rebuilt).toEqual(viaJson(next));
    expectSameMaps(rebuilt, next);
  });

  it("rebuilds removals and whole replacements", () => {
    const removed = structuredClone(prev);
    delete removed.orders["ORD-77812"];
    expect(applyDelta(prev, diffData(prev, removed))).toEqual(removed);
    const reset = createInitialData(T0 + 60_000);
    expect(applyDelta(prev, diffData(prev, reset))).toEqual(reset);
  });

  it("leaves the previous state untouched", () => {
    const before = structuredClone(prev);
    applyDelta(prev, diffData(prev, triggerScenario(prev, 2, T0)));
    expect(prev).toEqual(before);
  });
});
