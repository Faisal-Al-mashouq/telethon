"use client";

// Sentinel's client state: the latest server snapshot plus what this browser is doing with it.
// The stream is the truth (DESIGN.md §3.11): write responses only settle their promise, they are
// never merged in, except reset's snapshot, which is taken whole.

import { useEffect } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { DemoApiError, apiBaseUrl } from "@/data/api";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import { apiErrorMessage, documentLocale } from "@/i18n/apiError";
import { messages } from "@/i18n/messages";
import { translate, type Vars } from "@/i18n/translate";
import {
  createSentinelApi,
  type InjectReply,
  type SentinelApi,
} from "./sentinelApi";
import { finishedRemediations, newIncidentIds } from "./select";
import type { DefectId, PlaybookId, SentinelSnapshot } from "./types";

export type Connection = "disabled" | "connecting" | "live" | "reconnecting";

export interface Announcement {
  kind: "opened" | "done";
  incidentId: string;
  /** Changes with every announcement, so saying the same thing twice still reads out. */
  seq: number;
}

export interface SentinelStore {
  snapshot?: SentinelSnapshot;
  connection: Connection;
  selectedIncidentId?: string;
  /** Requests in flight, by incident id or `playbook:<id>`, `inject:<defect>`, `reset`. */
  busy: Record<string, boolean>;
  /** The latest thing worth saying out loud: an incident opened or a fix finished. */
  announcement?: Announcement;
  select(incidentId: string): void;
  approve(incidentId: string): Promise<boolean>;
  setPlaybook(id: PlaybookId, enabled: boolean): Promise<boolean>;
  inject(defect: DefectId): Promise<InjectReply | undefined>;
  reset(): Promise<boolean>;
}

/** A dropped stream that doesn't come back within this long shows as reconnecting. */
const RECONNECT_GRACE_MS = 4_000;
/** Approve stays busy until the snapshot moves past awaiting approval, or this long at most. */
const BUSY_SAFETY_MS = 10_000;

let backend: SentinelApi | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createSentinelApi(url) : undefined;
})();
let closeStream: (() => void) | undefined;
/** The newest revision taken; the first snapshot after any (re)connect resets it. */
let revision: number | undefined;
let afterConnect = true;
/** The first snapshot after the page mounts never auto-selects or announces. */
let fresh = true;
let graceTimer: ReturnType<typeof setTimeout> | undefined;
const busyTimers = new Map<string, ReturnType<typeof setTimeout>>();
let seq = 0;

function say(key: string, vars?: Vars): string {
  const locale = documentLocale();
  return translate(messages[locale].sentinel, locale, key, vars);
}

function reportError(err: unknown) {
  console.error("Sentinel:", err);
  toast.error(apiErrorMessage(err, documentLocale()), {
    id: "sentinel-error",
  });
}

function setBusy(key: string, on: boolean) {
  clearTimeout(busyTimers.get(key));
  busyTimers.delete(key);
  const busy = { ...useSentinel.getState().busy };
  if (on) busy[key] = true;
  else delete busy[key];
  useSentinel.setState({ busy });
}

/** Approvals the snapshot shows have moved on are no longer busy. */
function settledBusy(
  busy: Record<string, boolean>,
  snapshot: SentinelSnapshot,
): Record<string, boolean> {
  let next = busy;
  for (const incident of snapshot.incidents) {
    if (
      busy[incident.id] &&
      incident.remediation.state !== "awaiting_approval"
    ) {
      if (next === busy) next = { ...busy };
      delete next[incident.id];
      clearTimeout(busyTimers.get(incident.id));
      busyTimers.delete(incident.id);
    }
  }
  return next;
}

function onSnapshot(next: SentinelSnapshot) {
  if (!afterConnect && revision !== undefined && next.revision <= revision)
    return;
  afterConnect = false;
  revision = next.revision;
  clearTimeout(graceTimer);
  graceTimer = undefined;

  const state = useSentinel.getState();
  const prev = fresh ? undefined : state.snapshot;
  fresh = false;
  const opened = newIncidentIds(prev, next);
  const done = finishedRemediations(prev, next);
  const announcement: Announcement | undefined = opened[0]
    ? { kind: "opened", incidentId: opened[0], seq: ++seq }
    : done[0]
      ? { kind: "done", incidentId: done[0], seq: ++seq }
      : state.announcement;

  useSentinel.setState({
    snapshot: next,
    connection: "live",
    busy: settledBusy(state.busy, next),
    selectedIncidentId: opened[0] ?? state.selectedIncidentId,
    announcement,
  });
}

function onStreamError(err: unknown, connectionLost: boolean) {
  if (!connectionLost) {
    console.error("Sentinel stream: unreadable event", err);
    return;
  }
  // The server may have restarted: whatever it sends next is its current state.
  afterConnect = true;
  graceTimer ??= setTimeout(() => {
    graceTimer = undefined;
    useSentinel.setState({ connection: "reconnecting" });
  }, RECONNECT_GRACE_MS);
}

function openStream() {
  if (!backend || closeStream) return;
  afterConnect = true;
  closeStream = backend.subscribe(onSnapshot, undefined, onStreamError);
}

function stopStream() {
  closeStream?.();
  closeStream = undefined;
  clearTimeout(graceTimer);
  graceTimer = undefined;
}

/** Point the store at a backend, or at none (local mode). For tests and tooling. */
export function configureSentinelBackend(api: SentinelApi | undefined) {
  stopStream();
  for (const timer of busyTimers.values()) clearTimeout(timer);
  busyTimers.clear();
  backend = api;
  revision = undefined;
  fresh = true;
  useSentinel.setState({
    snapshot: undefined,
    connection: api ? "connecting" : "disabled",
    selectedIncidentId: undefined,
    busy: {},
    announcement: undefined,
  });
}

export const useSentinel = create<SentinelStore>()((set, get) => ({
  connection: backend ? "connecting" : "disabled",
  busy: {},

  select: (incidentId) => set({ selectedIncidentId: incidentId }),

  async approve(incidentId) {
    const api = backend;
    if (!api || get().busy[incidentId]) return false;
    setBusy(incidentId, true);
    busyTimers.set(
      incidentId,
      setTimeout(() => setBusy(incidentId, false), BUSY_SAFETY_MS),
    );
    try {
      await api.approve(incidentId, CURRENT_REVIEWER);
      const { snapshot, busy } = get();
      if (snapshot) set({ busy: settledBusy(busy, snapshot) });
      return true;
    } catch (err) {
      setBusy(incidentId, false);
      if (err instanceof DemoApiError && err.status === 409) {
        // No code: someone (or a double click) already approved it. Nothing to say.
        if (!err.code) return true;
        if (err.code === "kill_switch") {
          toast.error(say("toast.killSwitch"), { id: "sentinel-kill-switch" });
          return false;
        }
      }
      reportError(err);
      return false;
    }
  },

  async setPlaybook(id, enabled) {
    const api = backend;
    const key = `playbook:${id}`;
    if (!api || get().busy[key]) return false;
    setBusy(key, true);
    try {
      await api.setPlaybook(id, enabled);
      toast.message(say(enabled ? "toast.resumed" : "toast.stopped", { id }));
      return true;
    } catch (err) {
      reportError(err);
      return false;
    } finally {
      setBusy(key, false);
    }
  },

  async inject(defect) {
    const api = backend;
    const key = `inject:${defect}`;
    if (!api || get().busy[key]) return undefined;
    setBusy(key, true);
    try {
      return await api.inject(defect);
    } catch (err) {
      // Planted already (each defect once per reset): the button is about to disable itself.
      if (!(err instanceof DemoApiError && err.code === "already_injected"))
        reportError(err);
      return undefined;
    } finally {
      setBusy(key, false);
    }
  },

  async reset() {
    const api = backend;
    if (!api || get().busy.reset) return false;
    setBusy("reset", true);
    try {
      const snapshot = await api.reset();
      for (const timer of busyTimers.values()) clearTimeout(timer);
      busyTimers.clear();
      revision = snapshot.revision;
      set({
        snapshot,
        selectedIncidentId: undefined,
        busy: {},
        announcement: undefined,
      });
      return true;
    } catch (err) {
      setBusy("reset", false);
      reportError(err);
      return false;
    }
  },
}));

/**
 * Follow Sentinel's stream while the calling screen is mounted and the tab is visible. A hidden
 * tab lets go of its connection: browsers allow only six per host, and the app holds others.
 */
export function useSentinelStream() {
  useEffect(() => {
    if (!backend) return;
    fresh = true;
    if (!useSentinel.getState().snapshot)
      useSentinel.setState({ connection: "connecting" });
    openStream();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stopStream();
      else openStream();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopStream();
    };
  }, []);
}
