import { describe, expect, it } from "vitest";
import {
  STAGED_SENTINEL,
  TICKER_STEP_MS,
  completeFix,
  stagedSentinel,
} from "./stagedSentinel";

describe("STAGED_SENTINEL", () => {
  it("holds the engine's rehearsed values (DEMO-FLOW §3.6)", () => {
    expect(STAGED_SENTINEL).toMatchObject({
      subscribers: 12_000,
      eventsPerSecond: 14.2,
      count: 312,
      n: 1_733,
      rate: 0.18,
      baseline: 0.02,
      cap: 200,
      verified: 309,
      escalated: 3,
      fixMs: 8_000,
      detectionLatencyMs: 400,
      leadMs: 300_000,
      costPerContactSar: 6.59,
      smsAr: 217,
      smsEn: 92,
      ownerAggregatorId: "nova",
    });
    expect(STAGED_SENTINEL.verified + STAGED_SENTINEL.escalated).toBe(312);
    expect(STAGED_SENTINEL.smsAr + STAGED_SENTINEL.smsEn).toBe(309);
    expect(STAGED_SENTINEL.cohortLabel.en).toBe(
      "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B",
    );
    expect(STAGED_SENTINEL.humanQueue).toHaveLength(3);
  });

  it("never shows a full phone number or an internal ID in the SMS", () => {
    for (const text of Object.values(STAGED_SENTINEL.sms)) {
      expect(text).not.toMatch(/\d{5,}/);
      expect(text).not.toMatch(/ORD-|CR-|SEN-/);
    }
    for (const line of STAGED_SENTINEL.humanQueue)
      expect(line).toMatch(/^\+966 5• ••• ••\d\d$/);
  });
});

describe("stagedSentinel", () => {
  const injectedAt = 10_000;
  const approvedAt = 30_000;

  it("is all clear, with zero tiles, until the fault is planted", () => {
    const v = stagedSentinel({}, 5_000);
    expect(v.incident).toBeUndefined();
    expect(v.subscribers).toBe(12_000);
    expect(v.tiles).toMatchObject({
      affected: 0,
      contacts: 0,
      tickets: 0,
      avoided: 0,
      valueSar: 0,
    });
    expect(v.tiles.latencyMs).toBeUndefined();
    expect(v.ticker).toHaveLength(8);
    expect(v.ticker.some((l) => l.mark)).toBe(false);
  });

  it("shows the 312 incident at Nova awaiting a person once planted", () => {
    const v = stagedSentinel({ injectedAt }, injectedAt + 2000);
    expect(v.incident).toMatchObject({
      ownerAggregatorId: "nova",
      count: 312,
      rate: 0.18,
      baseline: 0.02,
      n: 1733,
      cap: 200,
      approvalReasons: ["blast_radius", "partner_system"],
      triangulation: { cell: "normal", cohort: "high", line: "normal" },
      remediation: { state: "awaiting_approval", verified: 0, escalated: 0 },
    });
    expect(v.incident?.linkedChange?.leadMs).toBe(300_000);
    expect(v.tiles).toMatchObject({
      latencyMs: 400,
      affected: 312,
      avoided: 0,
    });
    expect(v.ticker.some((l) => l.mark === "violation")).toBe(true);
  });

  it("verifies the fix over about 8 s, rising and never past 309", () => {
    const marks = { injectedAt, approvedAt };
    const early = stagedSentinel(marks, approvedAt + 1000);
    const mid = stagedSentinel(marks, approvedAt + 4000);
    expect(early.incident?.remediation.state).toBe("running");
    expect(early.incident?.remediation.approvedBy).toBe("layla");
    expect(mid.incident!.remediation.verified).toBeGreaterThan(
      early.incident!.remediation.verified,
    );
    expect(mid.incident!.remediation.verified).toBeLessThan(309);
    expect(mid.eventsPerSecond).toBeGreaterThan(14.2);
  });

  it("ends at 309 verified, 3 to a person, tiles 312 · 0 · 0 · 309 · SAR 2,036", () => {
    const v = stagedSentinel({ injectedAt, approvedAt }, approvedAt + 8000);
    expect(v.incident?.remediation).toMatchObject({
      state: "done",
      total: 312,
      verified: 309,
      escalated: 3,
    });
    expect(v.incident?.humanQueue).toHaveLength(3);
    expect(v.incident?.sentByLanguage).toEqual({ ar: 217, en: 92 });
    expect(v.tiles).toEqual({
      latencyMs: 400,
      affected: 312,
      contacts: 0,
      tickets: 0,
      avoided: 309,
      valueSar: 2036,
      costPerContactSar: 6.59,
    });
    expect(v.eventsPerSecond).toBe(14.2);
  });

  it("moves the ticker on with the clock, newest first", () => {
    const a = stagedSentinel({}, 0);
    const b = stagedSentinel({}, TICKER_STEP_MS);
    expect(b.ticker[1]).toEqual(a.ticker[0]);
    expect(b.ticker[0].id).not.toBe(a.ticker[0].id);
  });
});

describe("completeFix", () => {
  const S = STAGED_SENTINEL;
  const running = stagedSentinel({ injectedAt: 0, approvedAt: 1000 }, 3000);

  it("lands a fix that is still running on the engine's end state at once", () => {
    expect(running.incident?.remediation.state).toBe("running");
    const done = completeFix(running);
    expect(done.incident?.remediation).toMatchObject({
      state: "done",
      verified: 309,
      escalated: 3,
    });
    expect(done.incident?.humanQueue).toHaveLength(3);
    expect(done.incident?.sentByLanguage).toEqual({ ar: 217, en: 92 });
    expect(done.tiles).toMatchObject({
      affected: 312,
      contacts: 0,
      tickets: 0,
      avoided: 309,
      valueSar: 309 * S.costPerContactSar,
    });
  });

  it("keeps the live run's own cost per contact for the value", () => {
    const live = {
      ...running,
      tiles: { ...running.tiles, costPerContactSar: 6.59 },
    };
    expect(completeFix(live).tiles.valueSar).toBeCloseTo(309 * 6.59);
  });

  it("leaves a finished fix, or one not approved, as it is", () => {
    const finished = stagedSentinel({ injectedAt: 0, approvedAt: 0 }, 60_000);
    expect(completeFix(finished)).toBe(finished);
    const waiting = stagedSentinel({ injectedAt: 0 }, 1000);
    expect(completeFix(waiting)).toBe(waiting);
    const clear = stagedSentinel({}, 1000);
    expect(completeFix(clear)).toBe(clear);
  });
});
