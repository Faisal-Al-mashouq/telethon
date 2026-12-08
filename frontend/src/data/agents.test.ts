import { describe, expect, it } from "vitest";
import {
  agentIds,
  agents,
  DEFAULT_SETTINGS,
  limits,
  ownerOptions,
  parseSettings,
} from "./agents";

describe("agent definitions", () => {
  it("defines L0 then L1", () => {
    expect(agentIds).toEqual(["l0", "l1"]);
    expect(agentIds.map((id) => agents[id].id)).toEqual(["l0", "l1"]);
  });

  it("names every source and tool in both languages, with unique ids", () => {
    for (const id of agentIds) {
      const a = agents[id];
      for (const text of [
        a.name,
        a.role,
        ...a.knowledge.map((k) => k.name),
        ...a.tools.map((t) => t.summary),
      ]) {
        expect(text.en.trim()).not.toBe("");
        expect(text.ar.trim()).not.toBe("");
      }
      const toolIds = a.tools.map((t) => t.id);
      expect(new Set(toolIds).size).toBe(toolIds.length);
      const sourceIds = a.knowledge.map((k) => k.id);
      expect(new Set(sourceIds).size).toBe(sourceIds.length);
    }
  });

  it("says which tools the model calls, which steps the chat runs in code, and which aren't built", () => {
    const wiring = (id: "l0" | "l1") =>
      Object.fromEntries(agents[id].tools.map((t) => [t.id, t.wiring]));
    // L0's model only talks (backend/app/l0/agent.py); the chat's own steps find the order,
    // open the case and send the updates. Nothing checks a payment or hands over to a person yet.
    expect(wiring("l0")).toEqual({
      lookup_order: "scripted",
      check_payment: "planned",
      open_case: "scripted",
      send_message: "scripted",
      handoff_to_human: "planned",
    });
    // L1's model calls the tools backend/app/l1/tools.py implements, and no others.
    expect(wiring("l1")).toEqual({
      "logfire.query_traces": "model",
      "logfire.query_logs": "model",
      "logfire.query_metrics": "model",
      "orders.read": "model",
      "payments.read": "model",
      "aggregator.status": "model",
      "deploys.recent": "model",
      "runbooks.search": "model",
      "absher.match_id": "planned",
      group_into_incident: "planned",
    });
  });

  it("gives L0 the front-door tools and keeps the human handoff locked on", () => {
    const tools = agents.l0.tools;
    expect(tools.map((t) => t.id)).toEqual([
      "lookup_order",
      "check_payment",
      "open_case",
      "send_message",
      "handoff_to_human",
    ]);
    expect(tools.find((t) => t.id === "handoff_to_human")?.locked).toBe(true);
  });

  it("gives L1 read tools over Logfire, orders, payments, aggregators, deploys, runbooks and Absher", () => {
    const tools = agents.l1.tools;
    expect(tools.map((t) => t.id)).toEqual([
      "logfire.query_traces",
      "logfire.query_logs",
      "logfire.query_metrics",
      "orders.read",
      "payments.read",
      "aggregator.status",
      "deploys.recent",
      "runbooks.search",
      "absher.match_id",
      "group_into_incident",
    ]);
    // The only thing L1 writes is a grouping inside Soob; nothing it does reaches a customer.
    expect(tools.filter((t) => t.access === "write").map((t) => t.id)).toEqual([
      "group_into_incident",
    ]);
  });

  it("lets L1 name the customer as the owner by default", () => {
    expect(ownerOptions).toEqual(["soob", "aggregator", "customer", "unknown"]);
    expect(DEFAULT_SETTINGS.l1.owners).toEqual([...ownerOptions]);
  });
});

describe("parseSettings", () => {
  it("falls back to the defaults for missing or broken input", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("{not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("42")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid saved values and defaults the rest", () => {
    const saved = parseSettings(
      JSON.stringify({
        l0: { handoffConfidence: 0.8, maxTurns: 99, languages: ["ar"] },
        l1: { owners: ["soob", "customer"], timeBudget: "fast" },
      }),
    );
    expect(saved.l0.handoffConfidence).toBe(0.8);
    expect(saved.l0.maxTurns).toBe(DEFAULT_SETTINGS.l0.maxTurns);
    expect(saved.l0.languages).toEqual(["ar"]);
    expect(saved.l1.timeBudget).toBe(DEFAULT_SETTINGS.l1.timeBudget);
    // "Unknown" is the fallback below the confidence bar, so it can't be taken away.
    expect(saved.l1.owners).toEqual(["soob", "customer", "unknown"]);
  });

  it("never leaves L0 with no language", () => {
    const saved = parseSettings(JSON.stringify({ l0: { languages: [] } }));
    expect(saved.l0.languages).toEqual(DEFAULT_SETTINGS.l0.languages);
  });

  it("keeps locked, scripted and planned tools on whatever was saved", () => {
    const saved = parseSettings(
      JSON.stringify({
        tools: {
          l0: { handoff_to_human: false, send_message: false },
          l1: { "deploys.recent": false, "absher.match_id": false },
        },
      }),
    );
    expect(saved.tools.l0.handoff_to_human).toBe(true);
    expect(saved.tools.l0.send_message).toBe(true);
    expect(saved.tools.l1["absher.match_id"]).toBe(true);
    expect(saved.tools.l1["deploys.recent"]).toBe(false);
    expect(saved.tools.l1["logfire.query_traces"]).toBe(true);
  });

  it("keeps numbers inside their limits", () => {
    const { min, max } = limits.ownerConfidence;
    expect(
      parseSettings(JSON.stringify({ l1: { ownerConfidence: min - 0.1 } })).l1
        .ownerConfidence,
    ).toBe(DEFAULT_SETTINGS.l1.ownerConfidence);
    expect(
      parseSettings(JSON.stringify({ l1: { ownerConfidence: max } })).l1
        .ownerConfidence,
    ).toBe(max);
  });
});
