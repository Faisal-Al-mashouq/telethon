import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/data/agents";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import {
  AGENT_SETTINGS_KEY,
  initialAgentConfig,
  useAgentConfig,
} from "./agentConfig";

const saved = () =>
  JSON.parse(window.localStorage.getItem(AGENT_SETTINGS_KEY) ?? "null");

beforeEach(() => {
  window.localStorage.clear();
  useAgentConfig.setState(initialAgentConfig());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T09:30:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("useAgentConfig", () => {
  it("starts from the defaults with no history", () => {
    const s = useAgentConfig.getState();
    expect(s.settings).toEqual(DEFAULT_SETTINGS);
    expect(s.changes).toEqual([]);
  });

  it("loads this device's saved settings and history", () => {
    window.localStorage.setItem(
      AGENT_SETTINGS_KEY,
      JSON.stringify({
        settings: { l1: { ownerConfidence: 0.7 } },
        changes: [
          {
            id: "c1",
            agent: "l1",
            key: "ownerConfidence",
            value: 0.7,
            by: "majed",
            at: 1,
          },
          { junk: true },
        ],
      }),
    );
    useAgentConfig.getState().load();
    const s = useAgentConfig.getState();
    expect(s.settings.l1.ownerConfidence).toBe(0.7);
    expect(s.changes).toHaveLength(1);
    expect(s.changes[0].by).toBe("majed");
  });

  it("records who changed a setting and when, and saves it", () => {
    useAgentConfig.getState().update("l0", "maxTurns", 8);
    const s = useAgentConfig.getState();
    expect(s.settings.l0.maxTurns).toBe(8);
    expect(s.changes[0]).toMatchObject({
      agent: "l0",
      key: "maxTurns",
      value: 8,
      by: CURRENT_REVIEWER,
      at: Date.parse("2026-12-07T09:30:00Z"),
    });
    expect(saved().settings.l0.maxTurns).toBe(8);
    expect(saved().changes).toHaveLength(1);
  });

  it("keeps the newest change first", () => {
    const { update } = useAgentConfig.getState();
    update("l1", "groupAfter", 4);
    update("l1", "timeBudget", 60);
    expect(useAgentConfig.getState().changes.map((c) => c.key)).toEqual([
      "timeBudget",
      "groupAfter",
    ]);
  });

  it("records one change while a slider is dragged through several values", () => {
    const { update } = useAgentConfig.getState();
    update("l1", "ownerConfidence", 0.55);
    vi.setSystemTime(Date.parse("2026-12-07T09:30:05Z"));
    update("l1", "ownerConfidence", 0.6);
    update("l1", "ownerConfidence", 0.65);
    const { changes } = useAgentConfig.getState();
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      value: 0.65,
      at: Date.parse("2026-12-07T09:30:05Z"),
    });
    // A minute later it's a new decision.
    vi.setSystemTime(Date.parse("2026-12-07T09:31:30Z"));
    update("l1", "ownerConfidence", 0.7);
    expect(useAgentConfig.getState().changes).toHaveLength(2);
  });

  it("ignores a change that keeps the same value", () => {
    useAgentConfig.getState().update("l0", "voice", true);
    expect(useAgentConfig.getState().changes).toEqual([]);
  });

  it("turns a model's tool off, but never a locked, scripted or planned one", () => {
    const { setTool } = useAgentConfig.getState();
    setTool("l1", "deploys.recent", false);
    setTool("l0", "handoff_to_human", false);
    setTool("l0", "lookup_order", false);
    setTool("l1", "absher.match_id", false);
    const s = useAgentConfig.getState();
    expect(s.settings.tools.l1["deploys.recent"]).toBe(false);
    expect(s.settings.tools.l0.handoff_to_human).toBe(true);
    expect(s.settings.tools.l0.lookup_order).toBe(true);
    expect(s.settings.tools.l1["absher.match_id"]).toBe(true);
    expect(s.changes).toHaveLength(1);
    expect(s.changes[0]).toMatchObject({
      agent: "l1",
      key: "tool",
      tool: "deploys.recent",
      value: false,
    });
  });

  it("resets one agent and records that", () => {
    const { update, reset } = useAgentConfig.getState();
    update("l0", "maxTurns", 9);
    update("l1", "timeBudget", 60);
    reset("l1");
    const s = useAgentConfig.getState();
    expect(s.settings.l1).toEqual(DEFAULT_SETTINGS.l1);
    expect(s.settings.l0.maxTurns).toBe(9);
    expect(s.changes[0]).toMatchObject({ agent: "l1", key: "reset" });
  });

  it("caps the history", () => {
    const { update } = useAgentConfig.getState();
    for (let i = 0; i < 40; i++) update("l0", "voice", i % 2 === 0);
    expect(useAgentConfig.getState().changes).toHaveLength(30);
  });

  it("still works when storage is blocked", () => {
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    expect(() =>
      useAgentConfig.getState().update("l0", "voice", false),
    ).not.toThrow();
    expect(useAgentConfig.getState().settings.l0.voice).toBe(false);
    spy.mockRestore();
  });
});
