// Demo worlds for the incident tests, built with the real engine so they match what the app does.

import {
  approve,
  createInitialData,
  editVerdict,
  postFix,
  reject,
  spawnCustomers,
} from "@/data/engine";
import { scenarios } from "@/data/scenarios";
import type { DemoData } from "@/data/state";
import type { Incident, ScenarioId } from "@/data/types";

/** 11:00 on 7 Dec in Riyadh, wherever the tests run: screens show Riyadh time. */
export const T0 = Date.UTC(2026, 11, 7, 8, 0);
export const MIN = 60_000;

export function seeded(now = T0): DemoData {
  return createInitialData(now);
}

function incidentOf(d: DemoData, scenarioId: ScenarioId): Incident {
  const found = Object.values(d.incidents).find(
    (i) => i.scenarioId === scenarioId,
  );
  if (!found) throw new Error(`no incident for scenario ${scenarioId}`);
  return found;
}

/** Scenario 5 (Nova eSIM) with `n` spawned customers, grouped and waiting for L2. */
export function novaInReview(n = 22, now = T0) {
  const d = spawnCustomers(createInitialData(now), n, 5, now);
  return { d, incident: incidentOf(d, 5) };
}

/** The same incident after Layla approves it two minutes later. */
export function novaApproved(n = 22, now = T0) {
  const { d: before, incident } = novaInReview(n, now);
  const d = approve(before, incident.caseIds[0], "layla", now + 2 * MIN);
  return { d, incident: d.incidents[incident.id] };
}

/** ...and after Nova's agent posts the fix eighteen minutes after that. */
export function novaFixed(n = 22, now = T0) {
  const { d: before, incident } = novaApproved(n, now);
  const d = postFix(
    before,
    incident.aggregatorCaseId!,
    { by: "nova-agent", note: scenarios[5].fixNote },
    now + 20 * MIN,
  );
  return { d, incident: d.incidents[incident.id] };
}

/** Scenario 3: L1 can't tell the owner (31%). Two spawned customers join the seeded case. */
export function unknownOwner(now = T0) {
  const d = spawnCustomers(createInitialData(now), 2, 3, now);
  return { d, incident: incidentOf(d, 3) };
}

/** Scenario 6: Sahab at 58%, low confidence. */
export function lowConfidence(now = T0) {
  const d = spawnCustomers(createInitialData(now), 1, 6, now);
  return { d, incident: incidentOf(d, 6) };
}

/** The seeded Rawabi incident, rejected by a reviewer. */
export function rejected(now = T0) {
  const d = reject(
    createInitialData(now),
    "CR-24818",
    "Retry worked",
    "majed",
    now + MIN,
  );
  return { d, incident: d.incidents["INC-0409"] };
}

/** The seeded Rawabi incident after a reviewer finds it's on the customers' side, then approves. */
export function customerSide(now = T0) {
  let d = editVerdict(
    createInitialData(now),
    "CR-24818",
    { owner: "customer" },
    "majed",
    now,
  );
  d = approve(d, "CR-24818", "majed", now + MIN);
  return { d, incident: d.incidents["INC-0409"] };
}
