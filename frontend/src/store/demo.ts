"use client";

// The demo's single source of truth: DemoData plus the engine's actions. It runs in one of two modes:
// - local (default): the built-in engine, persisted in localStorage and synced across tabs;
// - remote (NEXT_PUBLIC_CASERELAY_API_URL set): Commands go to the backend and DemoData follows its stream.
// Either way the presenter, console, portal and chat stay in step, and screens can't tell the difference.
// Feedback that says an action worked goes through whenApplied(), so remotely it waits for the server.
// Remotely, the customer's chat follows only its own view of the demo (hydrateDemo("customer")): no
// other customer's records reach a customer's browser.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { toast } from "sonner";
import {
  apiBaseUrl,
  createDemoApi,
  type Audience,
  type DemoApi,
} from "@/data/api";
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
 * A demo stored longer ago than this starts over on load: its clocks kept running, so yesterday's
 * rehearsal would open with every SLA long overdue.
 */
const STALE_AFTER_MS = 12 * 60 * 60_000;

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
  chatAppend(
    messages: Omit<ChatMessage, "id" | "at">[],
    turn?: { replyTo?: string; step?: ChatSession["step"] },
  ): ActionResult;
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
/** The same backend as the customer's chat sees it: its own view and its own commands only. */
let customerBackend: DemoApi | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createDemoApi(url, { audience: "customer" }) : undefined;
})();
/** Whose view this browser follows: set by hydrateDemo from the page it is on. */
let audience: Audience = "staff";
/** The commands the customer's own endpoint takes; anything else is the presenter's, sent as staff. */
const CUSTOMER_COMMANDS = new Set<Command["type"]>([
  "chatAppend",
  "chatStep",
  "chatReset",
  "escalate",
]);
/** One more each time the store changes backend or audience: a late reply for an older one is dropped. */
let generation = 0;
let closeStream: (() => void) | undefined;
/** True while a hidden tab has let go of its stream, to follow it again once it is shown. */
let pausedWhileHidden = false;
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

/**
 * Point the store at a backend (or back at the local engine with undefined), and at the customer's
 * view of it (the same backend when not given). For tests and tooling.
 */
export function configureDemoBackend(
  api: DemoApi | undefined,
  customerApi: DemoApi | undefined = api,
) {
  closeStream?.();
  closeStream = undefined;
  pausedWhileHidden = false;
  backend = api;
  customerBackend = customerApi;
  audience = "staff";
  generation += 1;
  revision = undefined;
  streamRecovered();
}

function follow() {
  const source = audience === "customer" ? customerBackend : backend;
  closeStream = source?.subscribe(onStreamSnapshot, onStreamError);
}

/**
 * Browsers allow six connections per host, and every tab's stream holds one: with six tabs open the
 * visible one couldn't send a command. A hidden tab lets go of its stream and follows it again when
 * shown; the first snapshot then brings it up to date.
 */
function onVisibilityChange() {
  if (!backend) return;
  if (document.visibilityState === "hidden") {
    if (!closeStream) return;
    closeStream();
    closeStream = undefined;
    pausedWhileHidden = true;
    return;
  }
  if (!pausedWhileHidden) return;
  pausedWhileHidden = false;
  // A server restarted meanwhile counts from 1 again: take its next snapshot whatever its revision.
  revision = undefined;
  follow();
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
        // The customer's chat sends its own commands through its own endpoint, which answers with its
        // own view. The presenter's other commands go as staff, and their reply (the whole demo) is
        // not taken into the chat's view: the chat's stream brings what changed.
        const asCustomer = audience === "customer" && customerBackend;
        const api =
          asCustomer && CUSTOMER_COMMANDS.has(cmd.type)
            ? customerBackend!
            : backend;
        const adopts = !asCustomer || api === customerBackend;
        const sentIn = generation;
        return api.send(cmd).then(
          (reply) => {
            // A reply from a backend that has since been switched away from is old news.
            if (adopts && generation === sentIn)
              adopt(reply.data, reply.revision);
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
        chatAppend: (messages, turn) =>
          dispatch({ type: "chatAppend", messages, ...turn }),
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
let watchingVisibility = false;

/**
 * Local: load the browser copy (or start fresh), then follow changes made in other tabs.
 * Remote: restore the presenter's own state, then follow the backend's snapshots; ready on the first.
 * The customer's chat passes "customer" and follows only its own view; a page that changes audience
 * calls it again, and the store switches streams and waits for the new one's first snapshot.
 */
export async function hydrateDemo(target: Audience = "staff") {
  await useDemo.persist.rehydrate();
  if (backend) {
    if (target !== audience) {
      closeStream?.();
      closeStream = undefined;
      audience = target;
      generation += 1;
      revision = undefined;
      useDemo.setState({ ready: false });
    }
    if (!closeStream && !pausedWhileHidden) {
      // A tab opened in the background waits until it is shown.
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      )
        pausedWhileHidden = true;
      else follow();
    }
    if (!watchingVisibility && typeof document !== "undefined") {
      watchingVisibility = true;
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    return;
  }

  const { data } = useDemo.getState();
  if (
    !data ||
    data.version !== DATA_VERSION ||
    data.demoStartedAt === 0 ||
    Date.now() - data.demoStartedAt > STALE_AFTER_MS
  ) {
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
