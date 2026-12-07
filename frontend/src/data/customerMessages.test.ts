import { describe, expect, it } from "vitest";
import { createInitialData, triggerScenario } from "./engine";
import { customerAck, customerFixed } from "./customerMessages";
import { scenarios } from "./scenarios";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

describe("customerAck", () => {
  it("uses the scenario's own wording while the owner is the one L1 found", () => {
    const c = createInitialData(T0).cases["CR-24814"];
    expect(customerAck(c)).toEqual(scenarios[c.scenarioId].customerAck);
  });

  it("follows a human's edit to Soob instead of blaming the partner", () => {
    const c = structuredClone(createInitialData(T0).cases["CR-24814"]);
    c.verdict.owner = "soob";
    delete c.verdict.aggregatorId;
    const ack = customerAck(c);
    expect(ack.en).not.toMatch(/Sahab/);
    expect(ack.ar).not.toMatch(/سحاب/);
    expect(ack.en).toMatch(/our side/);
  });

  it("names the partner a human routed the case to", () => {
    const c = structuredClone(createInitialData(T0).cases["CR-24814"]);
    c.verdict.aggregatorId = "nova";
    const ack = customerAck(c);
    expect(ack.en).toMatch(/Nova Mobile/);
    expect(ack.ar).toMatch(/نوفا موبايل/);
  });
  it("tells the customer the fix is on their side when a human routes it there", () => {
    const c = structuredClone(createInitialData(T0).cases["CR-24814"]);
    c.verdict.owner = "customer";
    delete c.verdict.aggregatorId;
    const ack = customerAck(c);
    expect(ack.en).toMatch(/your side/);
    expect(ack.ar).toMatch(/من جهتك/);
    expect(ack.en).not.toMatch(/Sahab|\bour side/);
  });

  it("uses the scenario's own steps when L1 found a customer-side fault", () => {
    const c = createInitialData(T0).cases["CR-24827"];
    expect(customerAck(c)).toEqual(scenarios[7].customerAck);
  });
});

describe("customerFixed", () => {
  it("describes the outcome, whoever fixed it", () => {
    const c = createInitialData(T0).cases["CR-24814"];
    expect(customerFixed(c)).toEqual(scenarios[c.scenarioId].customerUpdate);
  });

  it("names no owner once a human routes the case away from the one L1 found", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const nova = Object.values(d.cases).find((c) => c.scenarioId === 5)!;
    expect(customerFixed(nova).en).toMatch(/Nova/);
    for (const verdict of [
      { owner: "soob" as const },
      { owner: "aggregator" as const, aggregatorId: "sahab" },
    ]) {
      const fixed = customerFixed({
        ...nova,
        verdict: {
          ...nova.verdict,
          ...verdict,
          aggregatorId: verdict.aggregatorId,
        },
      });
      expect(fixed.en).not.toMatch(/Nova/);
      expect(fixed.ar).not.toMatch(/نوفا/);
      expect(fixed.en).toMatch(/fixed/i);
    }
  });
});
