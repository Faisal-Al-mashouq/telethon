import { describe, expect, it } from "vitest";
import { commandTypes, runCommand, type Command } from "./commands";
import * as engine from "./engine";
import { CURRENT_REVIEWER } from "./fixtures";
import type { DemoData } from "./state";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SEC = 1000;
const me = CURRENT_REVIEWER;

/** Seed data plus a finished Scenario 5 pair, so approve and friends have something to act on. */
function base() {
  let d = engine.createInitialData(T0);
  d = engine.spawnCustomers(d, 2, 5, T0);
  return d;
}

describe("runCommand", () => {
  const now = T0 + 30 * SEC;

  const cases: Array<[Command, (d: DemoData) => DemoData]> = [
    [
      { type: "trigger", scenarioId: 2 },
      (d) => engine.triggerScenario(d, 2, now),
    ],
    [
      { type: "spawn", count: 3, scenarioId: 4 },
      (d) => engine.spawnCustomers(d, 3, 4, now),
    ],
    [
      {
        type: "escalate",
        orderId: "ORD-77812",
        text: "my esim won't activate",
        locale: "en",
        channel: "chat",
      },
      (d) =>
        engine.escalateFromChat(
          d,
          {
            orderId: "ORD-77812",
            text: "my esim won't activate",
            locale: "en",
            channel: "chat",
          },
          now,
        ),
    ],
    [
      { type: "approve", caseId: "CR-24831" },
      (d) => engine.approve(d, "CR-24831", me, now),
    ],
    [
      {
        type: "edit",
        caseId: "CR-24811",
        patch: { owner: "aggregator", aggregatorId: "sahab" },
      },
      (d) =>
        engine.editVerdict(
          d,
          "CR-24811",
          { owner: "aggregator", aggregatorId: "sahab" },
          me,
          now,
        ),
    ],
    [
      { type: "reject", caseId: "CR-24811", reason: "Duplicate" },
      (d) => engine.reject(d, "CR-24811", "Duplicate", me, now),
    ],
    [
      { type: "reassign", caseId: "CR-24811", assignee: "majed" },
      (d) => engine.reassign(d, "CR-24811", "majed", me, now),
    ],
    [
      { type: "reveal", caseId: "CR-24811" },
      (d) => engine.reveal(d, "CR-24811", me, now),
    ],
    [
      { type: "markFixed", caseId: "CR-24790" },
      (d) => engine.markFixed(d, "CR-24790", me, now),
    ],
    [
      {
        type: "postFix",
        aggregatorCaseId: "AC-1036",
        by: "sahab-ops",
        note: "Fixed it",
      },
      (d) =>
        engine.postFix(
          d,
          "AC-1036",
          { by: "sahab-ops", note: "Fixed it" },
          now,
        ),
    ],
    [
      { type: "stopAutoJoin", incidentId: "INC-0409" },
      (d) => engine.stopAutoJoin(d, "INC-0409", CURRENT_REVIEWER, now),
    ],
    [
      {
        type: "returnCase",
        aggregatorCaseId: "AC-1036",
        by: "sahab-ops",
        reason: "Not ours",
      },
      (d) =>
        engine.returnCase(
          d,
          "AC-1036",
          { by: "sahab-ops", reason: "Not ours" },
          now,
        ),
    ],
    [
      {
        type: "chatAppend",
        messages: [{ from: "customer", text: "hello" }],
      },
      (d) => engine.chatAppend(d, [{ from: "customer", text: "hello" }], now),
    ],
    [
      { type: "chatStep", step: "phone" },
      (d) => engine.chatSetStep(d, "phone"),
    ],
    [{ type: "chatReset" }, (d) => engine.chatReset(d)],
    [{ type: "reset" }, () => engine.createInitialData(now)],
  ];

  it.each(cases)("runs %o through the matching engine function", (cmd, fn) => {
    const d = base();
    expect(runCommand(d, cmd, now)).toEqual(fn(d));
  });

  it("acts as the current reviewer", () => {
    const d = runCommand(base(), { type: "reveal", caseId: "CR-24811" }, now);
    expect(d.cases["CR-24811"].actions.at(-1)).toEqual({
      kind: "revealed",
      by: me,
      at: now,
    });
  });

  it("switches the aggregator agents off and on", () => {
    const d = base();
    const off = runCommand(d, { type: "setAgentAuto", on: false }, now);
    expect(off.agentAuto).toBe(false);
    expect(off).not.toBe(d);
    expect(runCommand(off, { type: "setAgentAuto", on: true }, now)).toEqual(d);
  });

  it("returns the same object when nothing changes", () => {
    const d = base();
    expect(runCommand(d, { type: "setAgentAuto", on: true }, now)).toBe(d);
    expect(runCommand(d, { type: "approve", caseId: "CR-missing" }, now)).toBe(
      d,
    );
  });

  it("lists every command type once", () => {
    expect(new Set(commandTypes).size).toBe(commandTypes.length);
    expect([...commandTypes].sort()).toEqual(
      [
        "approve",
        "chatAppend",
        "chatReset",
        "chatStep",
        "edit",
        "escalate",
        "markFixed",
        "postFix",
        "reassign",
        "reject",
        "reset",
        "returnCase",
        "reveal",
        "setAgentAuto",
        "spawn",
        "stopAutoJoin",
        "trigger",
      ].sort(),
    );
  });
});

describe("runCommand: L0's turn", () => {
  const now = Date.UTC(2026, 11, 8, 9, 0);
  const said = () =>
    runCommand(
      engine.chatReset(engine.createInitialData(now)),
      { type: "chatAppend", messages: [{ from: "customer", text: "broken" }] },
      now,
    );
  const turn = (replyTo: string): Command => ({
    type: "chatAppend",
    messages: [{ from: "l0", textKey: "l0.askPhone", widget: "phone" }],
    replyTo,
    step: "phone",
  });

  it("lands with its step when it answers the latest message", () => {
    const d = said();
    const after = runCommand(d, turn(d.chat.messages.at(-1)!.id), now);
    expect(after.chat.messages.at(-1)?.textKey).toBe("l0.askPhone");
    expect(after.chat.step).toBe("phone");
  });

  it("changes nothing when another tab already answered that message", () => {
    const d = said();
    const answered = runCommand(d, turn(d.chat.messages.at(-1)!.id), now);
    expect(runCommand(answered, turn(d.chat.messages.at(-1)!.id), now)).toBe(
      answered,
    );
  });
});
