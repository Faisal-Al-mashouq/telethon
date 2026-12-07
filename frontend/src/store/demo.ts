"use client";

// The demo's single source of truth: DemoData plus the engine's actions. It runs in one of two modes:
// - local (default): the built-in engine, persisted in localStorage and synced across tabs;
// - remote (NEXT_PUBLIC_CASERELAY_API_URL set): Commands go to the backend and DemoData follows its stream.
// Either way the presenter, console, portal and chat stay in step, and screens can't tell the difference.
// Feedback that says an action worked goes through whenApplied(), so remotely it waits for the server.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { toast } from "sonner";
import { apiBaseUrl, createDemoApi, type DemoApi } from "@/data/api";
import { apiErrorKind, apiErrorMessage, documentLocale } from "@/i18n/apiError";
import { messages } from "@/i18n/messages";
import { translate } from "@/i18n/translate";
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

/**
 * What an action returns. Locally it has already been applied: undefined. Remotely, a promise of
 * whether the server applied it; it never rejects, the store has already reported the failure.
 */
export type ActionResult = Promise<boolean> | undefined;

/** Run `onApplied` once an action has taken effect (at once locally), or `onFailed` if it didn't. */
export function whenApplied(
  result: ActionResult,
  onApplied: () => void,
  onFailed?: () => void,
) {
  if (!result) return onApplied();
  void result.then((ok) => (ok ? onApplied() : onFailed?.()));
}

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
  /** Letter shortcuts in the console (A, E, R, G). The reviewer can turn them off (WCAG 2.1.4). */
  shortcuts: boolean;

  trigger(scenarioId: ScenarioId): ActionResult;
  spawn(count: number, scenarioId: ScenarioId): ActionResult;
  escalate(input: {
    orderId: string;
    text: string;
    locale: Locale;
    channel: Channel;
  }): ActionResult;
  approve(caseId: string): ActionResult;
  edit(
    caseId: string,
    patch: { owner?: OwnerKind; aggregatorId?: string; description?: string },
  ): ActionResult;
  reject(caseId: string, reason: string): ActionResult;
  reassign(caseId: string, assignee: string): ActionResult;
  reveal(caseId: string): ActionResult;
  markFixed(caseId: string): ActionResult;
  postFix(
    aggregatorCaseId: string,
    by: string,
    note: string | Localized,
  ): ActionResult;
  returnCase(
    aggregatorCaseId: string,
    by: string,
    reason: string,
  ): ActionResult;
  stopAutoJoin(incidentId: string): ActionResult;
  tick(): void;
  setAgentAuto(on: boolean): ActionResult;
  chatAppend(messages: Omit<ChatMessage, "id" | "at">[]): ActionResult;
  chatStep(step: ChatSession["step"]): ActionResult;
  chatReset(): ActionResult;
  timer(action: "start" | "stop" | "reset"): void;
  setPresenterOpen(open: boolean): void;
  setShortcuts(on: boolean): void;
  reset(): ActionResult;
}

/** The backend when running remote, chosen once from the environment; undefined runs the local engine. */
let backend: DemoApi | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createDemoApi(url) : undefined;
})();
let closeStream: (() => void) | undefined;
/** The newest server revision adopted so far; undefined until the server has sent one. */
let revision: number | undefined;
/** True from a dropped stream until its next snapshot. */
let streamDown = false;
/** Pending while a dropped stream may still come back on its own before anyone is told. */
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** True while the reconnecting notice is on screen. */
let noticeShown = false;

const RECONNECTING_TOAST = "caserelay-reconnecting";
/**
 * How long the stream may be down before the store says so. The server ends every stream after a
 * few minutes and the browser reconnects within seconds; that routine rollover shouldn't show.
 */
const RECONNECT_GRACE_MS = 5_000;

/** The stream is back (or no longer followed): cancel a pending notice and take down a shown one. */
function streamRecovered() {
  streamDown = false;
  clearTimeout(noticeTimer);
  noticeTimer = undefined;
  if (noticeShown) toast.dismiss(RECONNECTING_TOAST);
  noticeShown = false;
}

/** Point the store at a backend (or back at the local engine with undefined). For tests and tooling. */
export function configureDemoBackend(api: DemoApi | undefined) {
  closeStream?.();
  closeStream = undefined;
  backend = api;
  revision = undefined;
  streamRecovered();
}

/**
 * Take a server snapshot unless it is older than one already shown: a command's reply can arrive
 * after the stream has moved on. A snapshot without a revision is taken, but doesn't lower the mark.
 */
function adopt(data: DemoData, rev: number | undefined) {
  if (rev !== undefined) {
    if (revision !== undefined && rev <= revision) return;
    revision = rev;
  }
  useDemo.setState({ data });
}

function onStreamSnapshot(data: DemoData, rev: number | undefined) {
  if (streamDown) {
    // The first snapshot after a reconnect is the server's current state. Trust it even if its
    // revision is lower: the server may have restarted and counted again from the start.
    revision = undefined;
    streamRecovered();
  }
  adopt(data, rev);
  if (!useDemo.getState().ready) useDemo.setState({ ready: true });
}

function onStreamError(err: unknown, connectionLost: boolean) {
  if (!connectionLost) {
    console.error("CaseRelay stream: unreadable snapshot", err);
    return;
  }
  // The stream retries on its own; say so once per outage, not once per attempt, and only if it
  // hasn't come back within the grace period.
  if (streamDown) return;
  streamDown = true;
  noticeTimer = setTimeout(() => {
    noticeTimer = undefined;
    noticeShown = true;
    console.error("CaseRelay stream: connection lost", err);
    const locale = documentLocale();
    toast(translate(messages[locale].common, locale, "remote.reconnecting"), {
      id: RECONNECTING_TOAST,
      duration: Infinity,
    });
  }, RECONNECT_GRACE_MS);
}

function reportRemoteError(err: unknown) {
  console.error("CaseRelay backend:", err);
  // One toast per kind of failure, so a burst of failed commands doesn't stack up.
  toast.error(apiErrorMessage(err, documentLocale()), {
    id: `caserelay-error-${apiErrorKind(err)}`,
  });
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
      const dispatch = (cmd: Command): ActionResult => {
        if (!backend) {
          apply((d, now) => runCommand(d, cmd, now));
          return undefined;
        }
        const api = backend;
        return api.send(cmd).then(
          (reply) => {
            // A reply from a backend that has since been switched away from is old news.
            if (backend === api) adopt(reply.data, reply.revision);
            return true;
          },
          (err: unknown) => {
            reportRemoteError(err);
            return false;
          },
        );
      };
      return {
        data: engine.createInitialData(0),
        ready: false,
        presenterTimer: {},
        presenterOpen: false,
        shortcuts: true,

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
        stopAutoJoin: (incidentId) =>
          dispatch({ type: "stopAutoJoin", incidentId }),
        returnCase: (aggregatorCaseId, by, reason) =>
          dispatch({ type: "returnCase", aggregatorCaseId, by, reason }),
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
        setShortcuts: (on) => set({ shortcuts: on }),
        reset: () => dispatch({ type: "reset" }),
      };
    },
    {
      name: STORAGE_KEY,
      version: DATA_VERSION,
      storage: createJSONStorage(() => window.localStorage),
      skipHydration: true,
      // The presenter's timer is this browser's; demo data is only stored when it lives here.
      // The presenter panel is not stored: every load starts with it hidden.
      partialize: (s) => ({
        ...(backend ? {} : { data: s.data }),
        presenterTimer: s.presenterTimer,
        shortcuts: s.shortcuts,
      }),
      merge: (stored, current) => {
        const s = (stored ?? {}) as Partial<DemoStore>;
        return {
          ...current,
          ...(backend || !s.data ? {} : { data: s.data }),
          presenterTimer: s.presenterTimer ?? current.presenterTimer,
          shortcuts: s.shortcuts ?? current.shortcuts,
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
    closeStream ??= backend.subscribe(onStreamSnapshot, onStreamError);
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
