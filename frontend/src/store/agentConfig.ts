"use client";

import { create } from "zustand";
import {
  type AgentId,
  type AgentSettings,
  agentIds,
  agents,
  DEFAULT_SETTINGS,
  type L0Settings,
  type L1Settings,
  parseSettings,
  switchable,
} from "@/data/agents";
import { CURRENT_REVIEWER } from "@/data/fixtures";

// The agents' settings and who changed them, saved per device. A real backend would keep these
// server-side with the same change records.

export const AGENT_SETTINGS_KEY = "caserelay-agent-settings";
const MAX_CHANGES = 30;
/** Slider moves this close together are one decision. */
const MERGE_MS = 30_000;

interface SettingsOf {
  l0: L0Settings;
  l1: L1Settings;
}

export type SettingKey = keyof L0Settings | keyof L1Settings;
export type ChangeValue = string | number | boolean | string[];

/** One human change to an agent: a setting, a tool switched on or off, or a reset. */
export interface ConfigChange {
  id: string;
  agent: AgentId;
  key: SettingKey | "tool" | "reset";
  tool?: string;
  value?: ChangeValue;
  by: string;
  at: number;
}

interface AgentConfigStore {
  settings: AgentSettings;
  changes: ConfigChange[];
  load(): void;
  update<A extends AgentId, K extends keyof SettingsOf[A]>(
    agent: A,
    key: K,
    value: SettingsOf[A][K],
  ): void;
  setTool(agent: AgentId, toolId: string, on: boolean): void;
  reset(agent: AgentId): void;
}

export const initialAgentConfig = () => ({
  settings: structuredClone(DEFAULT_SETTINGS),
  changes: [] as ConfigChange[],
});

function isChange(value: unknown): value is ConfigChange {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.id === "string" &&
    (agentIds as readonly unknown[]).includes(c.agent) &&
    typeof c.key === "string" &&
    typeof c.by === "string" &&
    typeof c.at === "number"
  );
}

function save(state: Pick<AgentConfigStore, "settings" | "changes">) {
  try {
    window.localStorage.setItem(
      AGENT_SETTINGS_KEY,
      JSON.stringify({ settings: state.settings, changes: state.changes }),
    );
  } catch {
    // Storage can be blocked (private windows); the change still holds for this page.
  }
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export const useAgentConfig = create<AgentConfigStore>()((set, get) => {
  const record = (
    settings: AgentSettings,
    change: Omit<ConfigChange, "id" | "by" | "at">,
  ) => {
    const at = Date.now();
    const [last, ...older] = get().changes;
    const merge =
      last !== undefined &&
      typeof change.value === "number" &&
      last.agent === change.agent &&
      last.key === change.key &&
      last.by === CURRENT_REVIEWER &&
      at - last.at < MERGE_MS;
    const changes = [
      {
        id: merge ? last.id : `${at}-${get().changes.length}`,
        by: CURRENT_REVIEWER,
        at,
        ...change,
      },
      ...(merge ? older : get().changes),
    ].slice(0, MAX_CHANGES);
    set({ settings, changes });
    save({ settings, changes });
  };

  return {
    ...initialAgentConfig(),
    load() {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(AGENT_SETTINGS_KEY);
      } catch {
        // Fall back to the defaults.
      }
      let saved: Record<string, unknown> = {};
      try {
        const parsed: unknown = raw === null ? null : JSON.parse(raw);
        if (parsed && typeof parsed === "object")
          saved = parsed as Record<string, unknown>;
      } catch {
        // Broken JSON: defaults.
      }
      set({
        settings: parseSettings(JSON.stringify(saved.settings ?? null)),
        changes: Array.isArray(saved.changes)
          ? saved.changes.filter(isChange).slice(0, MAX_CHANGES)
          : [],
      });
    },
    update(agent, key, value) {
      const { settings } = get();
      const current = settings[agent] as SettingsOf[typeof agent];
      if (same(current[key], value)) return;
      record(
        { ...settings, [agent]: { ...current, [key]: value } },
        { agent, key: key as SettingKey, value: value as ChangeValue },
      );
    },
    setTool(agent, toolId, on) {
      const def = agents[agent].tools.find((t) => t.id === toolId);
      const { settings } = get();
      if (!def || !switchable(def) || settings.tools[agent][toolId] === on)
        return;
      record(
        {
          ...settings,
          tools: {
            ...settings.tools,
            [agent]: { ...settings.tools[agent], [toolId]: on },
          },
        },
        { agent, key: "tool", tool: toolId, value: on },
      );
    },
    reset(agent) {
      const { settings } = get();
      const defaults = structuredClone(DEFAULT_SETTINGS);
      record(
        {
          ...settings,
          [agent]: defaults[agent],
          tools: { ...settings.tools, [agent]: defaults.tools[agent] },
        },
        { agent, key: "reset" },
      );
    },
  };
});
