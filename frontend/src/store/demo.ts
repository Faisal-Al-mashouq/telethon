"use client";

// The demo's single source of truth: DemoData plus the engine's actions. It runs in one of two modes:
// - local (default): the built-in engine, persisted in localStorage and synced across tabs;
// - remote (NEXT_PUBLIC_CASERELAY_API_URL set): Commands go to the backend and DemoData follows its stream.
// Either way the presenter, console, portal and chat stay in step, and screens can't tell the difference.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { toast } from "sonner";
import { apiBaseUrl, createDemoApi, type DemoApi } from "@/data/api";
import * as engine from "@/data/engine";
import { runCommand, type Command } from "@/data/commands";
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
  reset(): void;
}

/** The backend when running remote, chosen once from the environment; undefined runs the local engine. */
let backend: DemoApi | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createDemoApi(url) : undefined;
})();
let closeStream: (() => void) | undefined;

/** Point the store at a backend (or back at the local engine with undefined). For tests and tooling. */
export function configureDemoBackend(api: DemoApi | undefined) {
  closeStream?.();
  closeStream = undefined;
  backend = api;
}

function reportRemoteError(err: unknown) {
  console.error("CaseRelay backend:", err);
  toast.error(err instanceof Error ? err.message : String(err));
}

export const useDemo = create<DemoStore>()(
  persist(
    (set, get) => {
      const apply = (fn: (d: DemoData, now: number) => DemoData) => {
        const before = get().data;
        const after = fn(before, Date.now());
        if (after !== before) set({ data: after });
      };
      // Every action a person takes goes through here as a Command; only the clock calls tick.
      const dispatch = (cmd: Command) => {
        if (!backend) return apply((d, now) => runCommand(d, cmd, now));
        backend.send(cmd).then((data) => set({ data }), reportRemoteError);
      };
      return {
        data: engine.createInitialData(0),
        ready: false,
        presenterTimer: {},
        presenterOpen: true,

        trigger: (scenarioId) => dispatch({ type: "trigger", scenarioId }),
        spawn: (count, scenarioId) =>
          dispatch({ type: "spawn", count, scenarioId }),
        escalate: (input) => dispatch({ type: "escalate", ...input }),
        approve: (caseId) => dispatch({ type: "approve", caseId }),
        edit: (caseId, patch) => dispatch({ type: "edit", caseId, patch }),
        reject: (caseId, reason) =>
          dispatch({ type: "reject", caseId, reason }),
        reassign: (caseId, assignee) =>
          dispatch({ type: "reassign", caseId, assignee }),
        reveal: (caseId) => dispatch({ type: "reveal", caseId }),
        markFixed: (caseId) => dispatch({ type: "markFixed", caseId }),
        postFix: (aggregatorCaseId, by, note) =>
          dispatch({ type: "postFix", aggregatorCaseId, by, note }),
        // In remote mode the server runs the clock.
        tick: () => {
          if (!backend) apply((d, now) => engine.tick(d, now));
        },
        setAgentAuto: (on) => dispatch({ type: "setAgentAuto", on }),
        chatAppend: (messages) => dispatch({ type: "chatAppend", messages }),
        chatStep: (step) => dispatch({ type: "chatStep", step }),
        chatReset: () => dispatch({ type: "chatReset" }),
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
        reset: () => dispatch({ type: "reset" }),
      };
    },
    {
      name: STORAGE_KEY,
      version: DATA_VERSION,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
      // The presenter's timer and panel are this browser's; demo data is only stored when it lives here.
      partialize: (s) => ({
        ...(backend ? {} : { data: s.data }),
        presenterTimer: s.presenterTimer,
        presenterOpen: s.presenterOpen,
      }),
      merge: (stored, current) => {
        const s = (stored ?? {}) as Partial<DemoStore>;
        return {
          ...current,
          ...(backend || !s.data ? {} : { data: s.data }),
          presenterTimer: s.presenterTimer ?? current.presenterTimer,
          presenterOpen: s.presenterOpen ?? current.presenterOpen,
        };
      },
      // Older shapes are dropped; hydrateDemo() then starts a fresh demo.
      migrate: () => ({}) as Partial<DemoStore>,
    },
  ),
);

let syncing = false;

/**
 * Local: load the browser copy (or start fresh), then follow changes made in other tabs.
 * Remote: restore the presenter's own state, then follow the backend's snapshots; ready on the first.
 */
export async function hydrateDemo() {
  await useDemo.persist.rehydrate();
  if (backend) {
    closeStream ??= backend.subscribe(
      (data) => useDemo.setState({ data, ready: true }),
      (err) => console.error("CaseRelay stream:", err),
    );
    return;
  }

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
