import { describe, expect, it } from "vitest";
import { createInitialData } from "./engine";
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
});

describe("customerFixed", () => {
  it("describes the outcome, whoever fixed it", () => {
    const c = createInitialData(T0).cases["CR-24814"];
    expect(customerFixed(c)).toEqual(scenarios[c.scenarioId].customerUpdate);
  });
});
