"use client";

// The demo's single source of truth: DemoData plus the engine's actions, persisted in localStorage
// and synced across tabs so the presenter, console, portal and chat stay in step.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import * as engine from "@/data/engine";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import type { DemoData } from "@/data/state";
import type {
  Channel,
  ChatMessage,
  ChatSession,
  Locale,
  Localized,
  OwnerKind,
  ScenarioId,
} from "@/data/types";

export const STORAGE_KEY = "caserelay-demo-v1";
const DATA_VERSION = 1;

export interface PresenterTimer {
  startedAt?: number;
  stoppedAt?: number;
}

export interface DemoStore {
  data: DemoData;
  /** False until the browser copy is loaded; screens show their loading state until then. */
  ready: boolean;
  presenterTimer: PresenterTimer;
  presenterOpen: boolean;
  /** Letter shortcuts in the console (A, E, R, G, J, K). The reviewer can turn them off. */
  shortcuts: boolean;

  trigger(scenarioId: ScenarioId): void;
  spawn(count: number, scenarioId: ScenarioId): void;
  escalate(input: {
    orderId: string;
    text: string;
    locale: Locale;
    channel: Channel;
  }): void;
  approve(caseId: string): void;
  edit(
    caseId: string,
    patch: { owner?: OwnerKind; aggregatorId?: string; description?: string },
  ): void;
  reject(caseId: string, reason: string): void;
  reassign(caseId: string, assignee: string): void;
  reveal(caseId: string): void;
  markFixed(caseId: string): void;
  postFix(aggregatorCaseId: string, by: string, note: string | Localized): void;
  tick(): void;
  setAgentAuto(on: boolean): void;
  chatAppend(messages: Omit<ChatMessage, "id" | "at">[]): void;
  chatStep(step: ChatSession["step"]): void;
  chatReset(): void;
  timer(action: "start" | "stop" | "reset"): void;
  setPresenterOpen(open: boolean): void;
  setShortcuts(on: boolean): void;
  reset(): void;
}

export const useDemo = create<DemoStore>()(
  persist(
    (set, get) => {
      const apply = (fn: (d: DemoData, now: number) => DemoData) => {
        const before = get().data;
        const after = fn(before, Date.now());
        if (after !== before) set({ data: after });
      };
      const me = CURRENT_REVIEWER;
      return {
        data: engine.createInitialData(0),
        ready: false,
        presenterTimer: {},
        presenterOpen: true,
        shortcuts: true,

        trigger: (id) => apply((d, now) => engine.triggerScenario(d, id, now)),
        spawn: (count, id) =>
          apply((d, now) => engine.spawnCustomers(d, count, id, now)),
        escalate: (input) =>
          apply((d, now) => engine.escalateFromChat(d, input, now)),
        approve: (id) => apply((d, now) => engine.approve(d, id, me, now)),
        edit: (id, patch) =>
          apply((d, now) => engine.editVerdict(d, id, patch, me, now)),
        reject: (id, reason) =>
          apply((d, now) => engine.reject(d, id, reason, me, now)),
        reassign: (id, assignee) =>
          apply((d, now) => engine.reassign(d, id, assignee, me, now)),
        reveal: (id) => apply((d, now) => engine.reveal(d, id, me, now)),
        markFixed: (id) =>
          apply((d, now) => engine.markFixed(d, id, "platform", now)),
        postFix: (acId, by, note) =>
          apply((d, now) => engine.postFix(d, acId, { by, note }, now)),
        tick: () => apply((d, now) => engine.tick(d, now)),
        setAgentAuto: (on) =>
          set((s) => ({ data: { ...s.data, agentAuto: on } })),
        chatAppend: (messages) =>
          apply((d, now) => engine.chatAppend(d, messages, now)),
        chatStep: (step) => apply((d) => engine.chatSetStep(d, step)),
        chatReset: () => apply((d) => engine.chatReset(d)),
        timer: (action) =>
          set((s) => {
            const now = Date.now();
            if (action === "reset") return { presenterTimer: {} };
            if (action === "stop")
              return {
                presenterTimer: { ...s.presenterTimer, stoppedAt: now },
              };
            const { startedAt, stoppedAt } = s.presenterTimer;
            // Resume keeps the elapsed time: shift the start forward by the paused span.
            if (startedAt !== undefined && stoppedAt !== undefined) {
              return {
                presenterTimer: { startedAt: startedAt + (now - stoppedAt) },
              };
            }
            return { presenterTimer: { startedAt: startedAt ?? now } };
          }),
        setPresenterOpen: (open) => set({ presenterOpen: open }),
        setShortcuts: (on) => set({ shortcuts: on }),
        reset: () => set({ data: engine.createInitialData(Date.now()) }),
      };
    },
    {
      name: STORAGE_KEY,
      version: DATA_VERSION,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
      partialize: (s) => ({
        data: s.data,
        presenterTimer: s.presenterTimer,
        presenterOpen: s.presenterOpen,
        shortcuts: s.shortcuts,
      }),
      // Older shapes are dropped; hydrateDemo() then starts a fresh demo.
      migrate: () => ({}) as Partial<DemoStore>,
    },
  ),
);

let syncing = false;

/** Load the browser copy (or start fresh), then follow changes made in other tabs. */
export async function hydrateDemo() {
  await useDemo.persist.rehydrate();
  const { data } = useDemo.getState();
  if (!data || data.version !== DATA_VERSION || data.demoStartedAt === 0) {
    useDemo.setState({ data: engine.createInitialData(Date.now()) });
  }
  useDemo.setState({ ready: true });

  if (!syncing && typeof window !== "undefined") {
    syncing = true;
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) void useDemo.persist.rehydrate();
    });
  }
}
