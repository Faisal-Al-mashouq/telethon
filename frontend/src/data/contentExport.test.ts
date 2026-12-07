// @vitest-environment node
import { describe, expect, it } from "vitest";
import { matchBackendFixture } from "@/test/backendFixture";
import { buildContent } from "./contentExport";
import { AGENT_STEP_SECONDS, REMINDER_THRESHOLDS } from "./engine";
import {
  CURRENT_REVIEWER,
  DEMO_OTP,
  PORTAL_AGGREGATOR,
  REVIEW_SLA_MINUTES,
  aggregators,
  makeCustomer,
  seedCases,
} from "./fixtures";
import { investigationSeconds, scenarioIds, scenarios } from "./scenarios";

describe("buildContent", () => {
  const content = buildContent();

  it("survives a JSON round trip unchanged", () => {
    expect(JSON.parse(JSON.stringify(content))).toEqual(content);
  });

  it("carries the scenarios, people and seeds the engine reads", () => {
    expect(content.scenarioIds).toEqual(scenarioIds);
    expect(content.scenarios[5]).toEqual(scenarios[5]);
    expect(content.investigationSeconds[1]).toBe(investigationSeconds(1));
    expect(content.aggregators).toEqual(aggregators);
    expect(content.seedCases).toEqual(seedCases);
    expect(content.people.layla.kind).toBe("human");
  });

  it("carries the demo constants", () => {
    expect(content.constants).toEqual({
      REVIEW_SLA_MINUTES,
      CURRENT_REVIEWER,
      PORTAL_AGGREGATOR,
      DEMO_OTP,
      AGENT_STEP_SECONDS,
      REMINDER_THRESHOLDS,
    });
  });

  it("carries the tables makeCustomer draws from, so the backend can rebuild customers", () => {
    const { firstNames, lastNames, cities } = content.generatedCustomers;
    const n = 23;
    const first = firstNames[n % firstNames.length];
    const last = lastNames[(n * 5 + 3) % lastNames.length];
    const customer = makeCustomer(n);
    expect(customer.name.en).toBe(`${first.name.en} ${last.en}`);
    expect(customer.language).toBe(first.language);
    expect(customer.city).toEqual(cities[(n * 3) % cities.length]);
  });

  it("matches the committed backend/app/seed/content.json", () => {
    matchBackendFixture(
      "backend/app/seed/content.json",
      content,
      "contentExport",
    );
  });
});
