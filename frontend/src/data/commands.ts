// Every change a person can make to the demo, as data. The store dispatches these, and the
// backend accepts the same JSON on POST /api/commands. `tick` is not a command: only the clock calls it.

import * as engine from "./engine";
import { CURRENT_REVIEWER } from "./fixtures";
import type { DemoData } from "./state";
import type {
  Channel,
  ChatMessage,
  ChatSession,
  Locale,
  Localized,
  OwnerKind,
  ScenarioId,
} from "./types";

/** The longest free text the backend takes in a command (MAX_TEXT in backend/app/domain/commands.py). */
export const MAX_TEXT = 2000;

export type Command =
  | { type: "trigger"; scenarioId: ScenarioId }
  | { type: "spawn"; count: number; scenarioId: ScenarioId }
  | {
      type: "escalate";
      orderId: string;
      text: string;
      locale: Locale;
      channel: Channel;
    }
  | { type: "approve"; caseId: string }
  | {
      type: "edit";
      caseId: string;
      patch: { owner?: OwnerKind; aggregatorId?: string; description?: string };
    }
  | { type: "reject"; caseId: string; reason: string }
  | { type: "reassign"; caseId: string; assignee: string }
  | { type: "reveal"; caseId: string }
  | { type: "markFixed"; caseId: string }
  | {
      type: "postFix";
      aggregatorCaseId: string;
      by: string;
      note: string | Localized;
    }
  | {
      type: "returnCase";
      aggregatorCaseId: string;
      by: string;
      reason: string;
    }
  | { type: "stopAutoJoin"; incidentId: string }
  | { type: "setAgentAuto"; on: boolean }
  | {
      type: "chatAppend";
      messages: Omit<ChatMessage, "id" | "at">[];
      /**
       * The customer message this turn answers. If the chat has moved past it (another tab, or the
       * server's L0, answered first) the turn changes nothing, so L0 never answers twice.
       */
      replyTo?: string;
      /** The step the chat moves to with this turn, in the same change. */
      step?: ChatSession["step"];
    }
  | { type: "chatStep"; step: ChatSession["step"] }
  | { type: "chatReset" }
  | { type: "reset" };

export type CommandType = Command["type"];

export const commandTypes = [
  "trigger",
  "spawn",
  "escalate",
  "approve",
  "edit",
  "reject",
  "reassign",
  "reveal",
  "markFixed",
  "postFix",
  "returnCase",
  "stopAutoJoin",
  "setAgentAuto",
  "chatAppend",
  "chatStep",
  "chatReset",
  "reset",
] as const satisfies readonly CommandType[];

// Fails to compile when a command type is missing from the list above.
const allListed: [Exclude<CommandType, (typeof commandTypes)[number]>] extends [
  never,
]
  ? true
  : false = true;
void allListed;

/** Apply one command at `now`. Human actions are taken as the demo's signed-in reviewer. */
export function runCommand(
  data: DemoData,
  cmd: Command,
  now: number,
): DemoData {
  const me = CURRENT_REVIEWER;
  switch (cmd.type) {
    case "trigger":
      return engine.triggerScenario(data, cmd.scenarioId, now);
    case "spawn":
      return engine.spawnCustomers(data, cmd.count, cmd.scenarioId, now);
    case "escalate": {
      const { orderId, text, locale, channel } = cmd;
      return engine.escalateFromChat(
        data,
        { orderId, text, locale, channel },
        now,
      );
    }
    case "approve":
      return engine.approve(data, cmd.caseId, me, now);
    case "edit":
      return engine.editVerdict(data, cmd.caseId, cmd.patch, me, now);
    case "reject":
      return engine.reject(data, cmd.caseId, cmd.reason, me, now);
    case "reassign":
      return engine.reassign(data, cmd.caseId, cmd.assignee, me, now);
    case "reveal":
      return engine.reveal(data, cmd.caseId, me, now);
    case "markFixed":
      return engine.markFixed(data, cmd.caseId, me, now);
    case "postFix":
      return engine.postFix(
        data,
        cmd.aggregatorCaseId,
        { by: cmd.by, note: cmd.note },
        now,
      );
    case "returnCase":
      return engine.returnCase(
        data,
        cmd.aggregatorCaseId,
        { by: cmd.by, reason: cmd.reason },
        now,
      );
    case "stopAutoJoin":
      return engine.stopAutoJoin(data, cmd.incidentId, me, now);
    case "setAgentAuto":
      return data.agentAuto === cmd.on ? data : { ...data, agentAuto: cmd.on };
    case "chatAppend": {
      if (
        cmd.replyTo !== undefined &&
        data.chat.messages.at(-1)?.id !== cmd.replyTo
      )
        return data;
      const after = engine.chatAppend(data, cmd.messages, now);
      return cmd.step ? engine.chatSetStep(after, cmd.step) : after;
    }
    case "chatStep":
      return engine.chatSetStep(data, cmd.step);
    case "chatReset":
      return engine.chatReset(data);
    case "reset":
      return engine.createInitialData(now);
    default: {
      const unknown: never = cmd;
      throw new Error(`Unknown command: ${JSON.stringify(unknown)}`);
    }
  }
}
