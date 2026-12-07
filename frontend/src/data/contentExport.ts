// The demo's content as one JSON document, for the backend engine. It is committed as
// backend/app/seed/content.json; contentExport.test.ts fails when that file is stale.
// Rules stay in code on both sides (engine.ts, customerMessages.ts); only data is exported here.

import { AGENT_STEP_SECONDS, REMINDER_THRESHOLDS } from "./engine";
import {
  CURRENT_REVIEWER,
  DEMO_OTP,
  PORTAL_AGGREGATOR,
  REVIEW_SLA_MINUTES,
  aggregatorIds,
  aggregators,
  assignees,
  baselineCustomers,
  chatCustomer,
  chatOrders,
  cities,
  firstNames,
  lastNames,
  people,
  scenarioAggregator,
  scenarioProduct,
  seedAggregatorCases,
  seedCases,
} from "./fixtures";
import { investigationSeconds, scenarioIds, scenarios } from "./scenarios";
import type { ScenarioId } from "./types";

export function buildContent() {
  return {
    scenarioIds,
    scenarios,
    investigationSeconds: Object.fromEntries(
      scenarioIds.map((id) => [id, investigationSeconds(id)]),
    ) as Record<ScenarioId, number>,
    aggregatorIds,
    aggregators,
    scenarioAggregator,
    scenarioProduct,
    people,
    assignees,
    baselineCustomers,
    chatCustomer,
    chatOrders,
    seedCases,
    seedAggregatorCases,
    /** The tables makeCustomer(n) indexes into. */
    generatedCustomers: { firstNames, lastNames, cities },
    constants: {
      REVIEW_SLA_MINUTES,
      CURRENT_REVIEWER,
      PORTAL_AGGREGATOR,
      DEMO_OTP,
      AGENT_STEP_SECONDS,
      REMINDER_THRESHOLDS,
    },
  };
}

export type Content = ReturnType<typeof buildContent>;
