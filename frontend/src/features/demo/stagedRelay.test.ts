import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AGENT_STEPS,
  STAGED_CALLS,
  STAGED_RELAY,
  formatArgs,
  pacedPartner,
  stagedRelay,
  type RelayView,
} from "./stagedRelay";
import { PARTNER_PACE } from "./steps";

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
      "operator.status",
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

describe("pacedPartner", () => {
  // Live, 1 s after the approval: Nova's agent hasn't even picked the case up yet.
  const justSent: RelayView = stagedRelay(
    { preparedAt: 0, spawnedAt: 20_000, approvedAt: 30_000 },
    31_000,
  );
  const enteredAt = 31_000;

  it("replays Nova Assist's three steps in under 6 s, whatever the live agent is doing", () => {
    const at = (reveal: number) => pacedPartner(justSent, reveal, enteredAt);
    expect(at(0).partner.steps).toHaveLength(0);
    expect(at(PARTNER_PACE.ackMs).partner.steps.map((s) => s.kind)).toEqual([
      "acknowledged",
    ]);
    expect(at(PARTNER_PACE.statusMs).partner.status).toBe("fixing");
    const done = at(PARTNER_PACE.fixMs);
    expect(done.partner.steps.map((s) => s.kind)).toEqual([
      "acknowledged",
      "status",
      "fix",
    ]);
    expect(done.partner.status).toBe("fixed");
    expect(PARTNER_PACE.fixMs).toBeLessThan(6000);
  });

  it("says the engine's own fix time and tells all 21, once the fix lands", () => {
    const before = pacedPartner(justSent, PARTNER_PACE.fixMs - 1, enteredAt);
    expect(before.partner.fixedInMs).toBeUndefined();
    expect(before.told).toBe(0);
    const done = pacedPartner(justSent, Infinity, enteredAt);
    expect(done.partner.fixedInMs).toBe(STAGED_RELAY.fixMs);
    expect(done.told).toBe(21);
    // The steps keep the engine's own clock: picked up 5 s, fixed 17 s after it was sent.
    expect(done.partner.steps.map((s) => s.at - 30_000)).toEqual([
      5_000, 10_000, 17_000,
    ]);
  });

  it("puts both Arabic updates on Hana's phone: the ack at once, the fix with the fix", () => {
    const first = pacedPartner(justSent, 0, enteredAt);
    expect(first.updates.map((u) => u.kind)).toEqual(["ack"]);
    const done = pacedPartner(justSent, PARTNER_PACE.fixMs, enteredAt);
    expect(done.updates.map((u) => [u.kind, u.locale])).toEqual([
      ["ack", "ar"],
      ["fixed", "ar"],
    ]);
    expect(done.updates[0].body).toBe(justSent.updates[0].body);
    expect(done.updates[1].body).toMatch(/[؀-ۿ]/);
  });

  it("works before the approval has reached the case (queued behind L1)", () => {
    const queued = stagedRelay({ preparedAt: 0, spawnedAt: 20_000 }, 25_000);
    const done = pacedPartner(queued, Infinity, 25_000);
    expect(done.approval.state).toBe("approved");
    expect(done.partner.sentAt).toBe(25_000);
    expect(done.updates).toHaveLength(2);
    expect(done.told).toBe(21);
  });
});

describe("STAGED_CALLS against the backend's seed", () => {
  // The staged fallback is what the room sees if the backend drops: it must say what the live
  // run says, and never a clock time that a reset at another hour would make false.
  const seed = JSON.parse(
    readFileSync(resolve(process.cwd(), "../backend/app/l1/seed.json"), "utf8"),
  ).scenarios["5"];
  const finding = (tool: string) =>
    STAGED_CALLS.find((c) => c.tool === tool)?.finding;

  it("carries no clock time", () => {
    for (const call of STAGED_CALLS)
      expect(call.finding).not.toMatch(/\b\d{1,2}:\d{2}\b/);
  });

  it("quotes the order and partner-status findings word for word", () => {
    expect(finding("orders.read")).toContain(seed.order.detail);
    expect(finding("orders.read")).toContain(seed.order.state);
    expect(finding("operator.status")).toBe(
      `Nova Mobile: ${seed.aggregator.state} · ${seed.aggregator.detail}`,
    );
  });
});
