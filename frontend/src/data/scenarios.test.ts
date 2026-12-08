import { describe, expect, it } from "vitest";
import { investigationSeconds, scenarioIds, scenarios } from "./scenarios";
import type { Localized } from "./types";

const filled = (l: Localized) =>
  l.en.trim().length > 0 && l.ar.trim().length > 0;

describe.each(scenarioIds)("scenario %i", (id) => {
  const s = scenarios[id];

  it("has every customer-facing and reviewer-facing text in both languages", () => {
    for (const text of [
      s.title,
      s.customerStatement,
      s.verdict.title,
      s.verdict.description,
      s.customerAck,
      s.customerUpdate,
      s.fixNote,
    ]) {
      expect(filled(text)).toBe(true);
    }
    expect(s.investigation.every((step) => filled(step.label))).toBe(true);
    expect(filled(s.evidence.metric.label)).toBe(true);
  });

  it("runs its L1 steps in time order", () => {
    const times = s.investigation.map((step) => step.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(investigationSeconds(id)).toBe(times.at(-1));
  });

  it("highlights exactly one failing span, on the side its verdict blames", () => {
    const failing = s.evidence.trace.filter((span) => span.status === "error");
    // A fault on the customer's own phone leaves every span on our side and the partner's healthy.
    if (s.verdict.owner === "customer") {
      expect(failing).toHaveLength(0);
      return;
    }
    expect(failing).toHaveLength(1);
    if (s.verdict.owner !== "unknown")
      expect(failing[0].side).toBe(s.verdict.owner);
  });

  it("names an aggregator whenever the verdict blames one", () => {
    if (s.verdict.owner === "aggregator")
      expect(s.verdict.aggregatorId).toBeTruthy();
    expect(s.verdict.confidence).toBeGreaterThan(0);
    expect(s.verdict.confidence).toBeLessThanOrEqual(1);
  });

  it("never mentions an order ID in what customers read", () => {
    for (const text of [s.customerAck, s.customerUpdate]) {
      expect(text.en).not.toMatch(/ORD-\d+/);
      expect(text.ar).not.toMatch(/ORD-\d+/);
    }
  });

  it("never pins its verdict or evidence to a clock time, which a reset at any hour would make wrong", () => {
    // Log lines keep their own timestamps; what L1 and the reviewer read says "in the last 3 hours".
    const readable = { ...s.evidence, logs: [] };
    const text = JSON.stringify([
      s.investigation,
      s.verdict,
      readable,
      s.fixNote,
    ]);
    expect(text).not.toMatch(/\b\d\d:\d\d\b/);
  });
});

describe("Arabic copy", () => {
  // A Latin token ending in "+" reorders inside Arabic ("SM-DP+" shows as "+SM-DP")
  // unless it is wrapped in Unicode isolates.
  it("isolates Latin tokens that end in a neutral sign", () => {
    const arabic: string[] = [];
    JSON.stringify(
      scenarioIds.map((id) => scenarios[id]),
      (key, value) => {
        if (key === "ar") arabic.push(` ${value} `);
        return value;
      },
    );
    const tokens = arabic.flatMap((text) => [
      ...text.matchAll(/(.)([A-Za-z][\w-]*\+)(.)/gu),
    ]);
    expect(tokens.length).toBeGreaterThan(0);
    for (const [, before, token, after] of tokens)
      expect({ token, before, after }).toEqual({
        token,
        before: "⁦",
        after: "⁩",
      });
  });
});

describe("scenario 5 evidence", () => {
  // Soob is a broker. It sees its own services and its calls to Nova's API,
  // never the inside of Nova's eSIM server or the phone's own download.
  it("holds only what Soob can see from its side", () => {
    const { trace, logs } = scenarios[5].evidence;
    expect(
      logs.map((l) => l.service).filter((s) => !s.startsWith("soob-")),
    ).toEqual([]);
    expect(
      trace.filter((s) => s.side === "aggregator").map((s) => s.service),
    ).toEqual(["nova-api", "nova-api"]);
    expect(JSON.stringify(scenarios[5])).not.toMatch(/ES9\+|ES2\+|8\.2\.6/);
  });

  // Soob sells for every aggregator, so the others are the control group: the same
  // step through the same Soob flow, over the same window.
  it("compares Nova with the other aggregators over the same window", () => {
    const { rows } = scenarios[5].evidence.peers!;
    expect(rows.find((r) => r.aggregatorId === "nova")).toMatchObject({
      ok: 0,
      total: 23,
    });
    const others = rows.filter((r) => r.aggregatorId !== "nova");
    expect(others.map((r) => r.aggregatorId).sort()).toEqual([
      "rawabi",
      "sahab",
    ]);
    expect(others.reduce((n, r) => n + r.ok, 0)).toBe(61);
    expect(others.reduce((n, r) => n + r.total, 0)).toBe(63);
  });
});
