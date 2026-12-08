import { describe, expect, it } from "vitest";
import {
  AGENT_STEPS,
  STAGED_CALLS,
  STAGED_RELAY,
  formatArgs,
  stagedRelay,
} from "./stagedRelay";

describe("STAGED_RELAY", () => {
  it("runs at the engine's pace: L1 in 12 s, Nova's fix 17 s after approval", () => {
    expect(STAGED_RELAY.l1DoneMs).toBe(12_000);
    expect(STAGED_RELAY.pickUpMs).toBe(5_000);
    expect(STAGED_RELAY.confirmMs).toBe(10_000);
    expect(STAGED_RELAY.fixMs).toBe(17_000);
    expect(STAGED_RELAY.locale).toBe("ar");
  });

  it("replays L1's seven checks on the eSIM case, without payments.read", () => {
    expect(STAGED_CALLS.map((c) => c.tool)).toEqual([
      "orders.read",
      "logfire.query_traces",
      "logfire.query_logs",
      "deploys.recent",
      "logfire.query_metrics",
      "aggregator.status",
      "runbooks.search",
    ]);
    expect(STAGED_CALLS.filter((c) => !c.signal).map((c) => c.tool)).toEqual([
      "deploys.recent",
    ]);
  });

  it("formats a call's arguments in one compact line", () => {
    expect(formatArgs({ service: "soob-esim", window: 60 })).toBe(
      "service=soob-esim window=60",
    );
  });
});

describe("stagedRelay", () => {
  const preparedAt = 0;
  const spawnedAt = 20_000;
  const approvedAt = 30_000;

  it("has Hana's case under L1 for 12 s, then waiting for a person", () => {
    expect(stagedRelay({ preparedAt }, 5_000).reviewable).toBe(false);
    const v = stagedRelay({ preparedAt }, 12_000);
    expect(v).toMatchObject({
      reviewable: true,
      customers: 1,
      approval: { state: "waiting" },
      partner: { status: "none", steps: [] },
      updates: [],
      told: 0,
    });
    expect(v.verdict).toMatchObject({
      confidence: 0.92,
      ownerAggregatorId: "nova",
    });
    expect(v.peers).toEqual([
      { aggregatorId: "nova", ok: 0, total: 23 },
      { aggregatorId: "rawabi", ok: 27, total: 28 },
      { aggregatorId: "sahab", ok: 34, total: 35 },
    ]);
    expect(v.calls).toHaveLength(7);
  });

  it("groups the 20 other customers with hers over about 2 s", () => {
    const marks = { preparedAt, spawnedAt };
    expect(stagedRelay(marks, spawnedAt - 1).customers).toBe(1);
    const mid = stagedRelay(marks, spawnedAt + 1000).customers;
    expect(mid).toBeGreaterThan(1);
    expect(mid).toBeLessThan(21);
    expect(stagedRelay(marks, spawnedAt + 2000).customers).toBe(21);
    expect(stagedRelay(marks, spawnedAt + 60_000).customers).toBe(21);
  });

  it("sends the case to Nova on approval and tells Hana in Arabic", () => {
    const v = stagedRelay({ preparedAt, spawnedAt, approvedAt }, approvedAt);
    expect(v.approval).toEqual({
      state: "approved",
      by: "layla",
      at: approvedAt,
    });
    expect(v.partner).toMatchObject({
      status: "new",
      sentAt: approvedAt,
      slaDueAt: approvedAt + 4 * 3600_000,
    });
    expect(v.updates).toHaveLength(1);
    expect(v.updates[0]).toMatchObject({ kind: "ack", locale: "ar" });
    expect(v.updates[0].body).toContain("نوفا موبايل");
  });

  it("has Nova Assist pick up, confirm and fix it, and tells all 21", () => {
    const marks = { preparedAt, spawnedAt, approvedAt };
    expect(stagedRelay(marks, approvedAt + 5_000).partner.status).toBe(
      "acknowledged",
    );
    expect(stagedRelay(marks, approvedAt + 10_000).partner.status).toBe(
      "fixing",
    );
    const done = stagedRelay(marks, approvedAt + 17_000);
    expect(done.partner).toMatchObject({ status: "fixed", fixedInMs: 17_000 });
    expect(done.partner.steps.map((s) => s.kind)).toEqual([
      "acknowledged",
      "status",
      "fix",
    ]);
    expect(done.partner.steps[2].body).toBe(AGENT_STEPS.fix);
    expect(done.updates.map((u) => u.kind)).toEqual(["ack", "fixed"]);
    expect(done.told).toBe(21);
  });

  it("never puts an order or case ID in what Hana reads", () => {
    const done = stagedRelay(
      { preparedAt, spawnedAt, approvedAt },
      approvedAt + 20_000,
    );
    for (const u of done.updates) expect(u.body).not.toMatch(/ORD-|CR-/);
  });
});
