// A scripted run of the whole demo: commands and clock ticks at fixed times. Every intermediate
// DemoData is committed as backend/tests/golden/story.json (the first state in full, then one
// delta per step), and the Python engine must reproduce each one exactly.
// engineStory.test.ts fails when that file is stale.

import { runCommand, type Command } from "./commands";
import { createInitialData, tick } from "./engine";
import type { DemoData } from "./state";
import { diffData, type StoryDelta } from "./storyDelta";

/** A fixed start time, so the golden file never changes on its own. */
export const STORY_T0 = 1_765_000_000_000;

/** One step: a command, or a clock tick. `at` is milliseconds after STORY_T0. */
export type StoryStep =
  | { at: number; command: Command; tick?: undefined }
  | { at: number; tick: true; command?: undefined };

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

const at = (ms: number, command: Command): StoryStep => ({ at: ms, command });
const tickAt = (ms: number): StoryStep => ({ at: ms, tick: true });

// Ids follow from the engine's counters: cases from CR-24831, incidents from INC-0413 and
// aggregator cases from AC-1038.
const FIRST_S5 = "CR-24831";
const CHAT_CASE = "CR-24853";
const S2_INCIDENT_LEAD = "CR-24826";
/** Nova (4 h SLA, agent connected) gets the Scenario 5 incident, approved at +41 s. */
const NOVA_SENT = 41 * SEC;
/** Rawabi (6 h SLA, no agent) gets the rerouted Scenario 2 incident, approved at +100 s. */
const RAWABI_SENT = 100 * SEC;
const RAWABI_CASE = "AC-1039";

export const story: StoryStep[] = [
  // L1 investigates a Scenario 5 report (12 s), then groups a second one with it.
  at(0, { type: "trigger", scenarioId: 5 }),
  tickAt(1 * SEC), // still investigating: nothing changes
  tickAt(12 * SEC), // L1 finishes; no peer yet
  at(13 * SEC, { type: "trigger", scenarioId: 5 }),
  tickAt(25 * SEC), // L1 finishes and groups both into INC-0413
  at(26 * SEC, { type: "spawn", count: 20, scenarioId: 5 }), // all join INC-0413

  // Hana reports her eSIM in the web chat; L0 verifies her and escalates without an order ID.
  at(27 * SEC, {
    type: "chatAppend",
    messages: [
      {
        from: "customer",
        text: "My new 5G eSIM still won't activate. I paid for it yesterday.",
      },
    ],
  }),
  at(28 * SEC, {
    type: "chatAppend",
    messages: [{ from: "l0", textKey: "l0.askPhone", widget: "phone" }],
  }),
  at(28 * SEC, { type: "chatStep", step: "phone" }),
  at(30 * SEC, {
    type: "chatAppend",
    messages: [{ from: "customer", text: "+966552147731" }],
  }),
  at(31 * SEC, {
    type: "chatAppend",
    messages: [
      {
        from: "l0",
        textKey: "l0.codeSent",
        vars: { phone: "+966552147731" },
        widget: "code",
      },
    ],
  }),
  at(31 * SEC, { type: "chatStep", step: "code" }),
  at(33 * SEC, {
    type: "chatAppend",
    messages: [{ from: "customer", text: "482916" }],
  }),
  at(34 * SEC, {
    type: "chatAppend",
    messages: [
      { from: "l0", textKey: "l0.verified" },
      { from: "l0", textKey: "l0.foundOne", widget: "orders" },
    ],
  }),
  at(34 * SEC, { type: "chatStep", step: "order" }),
  at(36 * SEC, {
    type: "chatAppend",
    messages: [
      {
        from: "customer",
        text: "5G unlimited eSIM",
        vars: { orderId: "ORD-77812" },
      },
    ],
  }),
  at(37 * SEC, {
    type: "escalate",
    orderId: "ORD-77812",
    text: "My new 5G eSIM still won't activate. I paid for it yesterday.",
    locale: "en",
    channel: "chat",
  }),
  at(37 * SEC, {
    type: "chatAppend",
    messages: [{ from: "l0", textKey: "l0.escalatedEn", widget: "tracker" }],
  }),

  // The reviewer approves the incident while Nova's agent is switched off.
  at(40 * SEC, { type: "setAgentAuto", on: false }),
  at(NOVA_SENT, { type: "approve", caseId: FIRST_S5 }), // AC-1038 to Nova
  tickAt(46 * SEC), // the agent would be due now, but it is off
  tickAt(49 * SEC), // L1 finishes the chat case; it joins INC-0413, covered by the approval
  at(50 * SEC, { type: "reveal", caseId: CHAT_CASE }),
  // The reviewer ends the standing approval. A late report joins INC-0413 but waits for review,
  // and approving it adds it to the case Nova already has.
  at(51 * SEC, { type: "stopAutoJoin", incidentId: "INC-0413" }),
  at(52 * SEC, { type: "stopAutoJoin", incidentId: "INC-0413" }), // already stopped: no change
  at(53 * SEC, { type: "spawn", count: 1, scenarioId: 5 }),
  at(54 * SEC, { type: "approve", caseId: "CR-24854" }),

  // Soob-owned and customer-owned cases: approve, then close by hand.
  at(60 * SEC, { type: "approve", caseId: "CR-24811" }),
  // A Scenario 2 burst groups with the seeded Scenario 2 case into INC-0414.
  at(70 * SEC, { type: "spawn", count: 3, scenarioId: 2 }),
  at(80 * SEC, {
    type: "edit",
    caseId: S2_INCIDENT_LEAD,
    patch: {
      owner: "aggregator",
      aggregatorId: "rawabi",
      description:
        "Rawabi's ID check queue is stalled; the lines wait on their side.",
    },
  }),
  at(90 * SEC, { type: "reassign", caseId: "CR-24818", assignee: "majed" }),
  at(RAWABI_SENT, { type: "approve", caseId: S2_INCIDENT_LEAD }), // AC-1039 to Rawabi
  at(105 * SEC, { type: "approve", caseId: "CR-24829" }), // owner unknown: refused, no change
  at(110 * SEC, {
    type: "reject",
    caseId: "CR-24829",
    reason: "Not a fault: the bundle was bought for a different line.",
  }),
  at(120 * SEC, { type: "approve", caseId: "CR-24827" }),
  at(130 * SEC, { type: "markFixed", caseId: "CR-24811" }),
  at(140 * SEC, { type: "markFixed", caseId: "CR-24827" }),

  // Sahab's seeded AC-1036 (8 h SLA, sent 420 min before T0) reaches 90% at +12 min.
  tickAt(12 * MIN),
  // Sahab says the port-in fault isn't theirs. The case goes back to review, its reminders stop,
  // and the reviewer sends it again as a new case (AC-1040).
  at(13 * MIN, {
    type: "returnCase",
    aggregatorCaseId: "AC-1036",
    by: "sahab-ops",
    reason:
      "The previous operator rejected the port with PR-17. Our lookup sent the right ID.",
  }),
  at(13 * MIN + 1 * SEC, {
    type: "returnCase",
    aggregatorCaseId: "AC-1036",
    by: "sahab-ops",
    reason: "Again.",
  }), // already returned: no change
  tickAt(14 * MIN),
  at(15 * MIN, { type: "approve", caseId: "CR-24790" }),

  // Nova's case reaches 50% of its 4 h SLA with the agent still off.
  tickAt(NOVA_SENT + 2 * HOUR),
  at(NOVA_SENT + 2 * HOUR + 1 * SEC, { type: "setAgentAuto", on: true }),
  // The agent pulls the case, confirms it, then posts the fix: 5 s, 5 s, 7 s apart.
  tickAt(NOVA_SENT + 2 * HOUR + 2 * SEC),
  tickAt(NOVA_SENT + 2 * HOUR + 5 * SEC), // not due yet
  tickAt(NOVA_SENT + 2 * HOUR + 7 * SEC),
  tickAt(NOVA_SENT + 2 * HOUR + 14 * SEC),
  tickAt(NOVA_SENT + 2 * HOUR + 15 * SEC), // all fixed: nothing left to do

  // Rawabi has no agent: reminders at 50/75/90% of 6 h, then their team posts the fix.
  tickAt(RAWABI_SENT + 3 * HOUR),
  tickAt(RAWABI_SENT + 4.5 * HOUR),
  tickAt(RAWABI_SENT + 5.4 * HOUR),
  at(RAWABI_SENT + 5.5 * HOUR, {
    type: "postFix",
    aggregatorCaseId: RAWABI_CASE,
    by: "rawabi-ops",
    note: "Cleared the ID check queue; the new lines are active.",
  }),

  at(RAWABI_SENT + 5.5 * HOUR + 1 * MIN, { type: "chatReset" }),
  at(RAWABI_SENT + 6 * HOUR, { type: "reset" }),
];

export interface StoryRun {
  t0: number;
  steps: Array<StoryStep & { data: DemoData }>;
}

/** Play the story on the TypeScript engine from a fresh demo at STORY_T0. */
export function runStory(): StoryRun {
  let data = createInitialData(STORY_T0);
  const steps = story.map((step) => {
    const now = STORY_T0 + step.at;
    data = step.tick ? tick(data, now) : runCommand(data, step.command, now);
    return { ...step, data };
  });
  return { t0: STORY_T0, steps };
}

export interface StoryFile {
  t0: number;
  /** createInitialData(t0), in full. */
  initial: DemoData;
  /** Each step's state is applyDelta(previous state, delta). */
  steps: Array<StoryStep & { delta: StoryDelta }>;
}

/** The committed form of a run: the initial state, then only what each step changed. */
export function storyFile(run: StoryRun): StoryFile {
  const initial = createInitialData(run.t0);
  let prev = initial;
  const steps = run.steps.map(({ data, ...step }) => {
    const delta = diffData(prev, data);
    prev = data;
    return { ...step, delta };
  });
  return { t0: run.t0, initial, steps };
}
