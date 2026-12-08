"use client";

// Drives Sentinel for the stage: reset, plant the eSIM fault, approve the 312 fix, and follow the
// snapshot stream. Live when the backend answers; the first failure or timeout puts the lane on the
// staged timeline for the rest of the run. Views read only `view`, so they can't tell which.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DemoApiError, apiBaseUrl } from "@/data/api";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import {
  createSentinelApi,
  type SentinelApi,
} from "@/features/sentinel/sentinelApi";
import type {
  SentinelIncident,
  SentinelSnapshot,
} from "@/features/sentinel/types";
import {
  TIMEOUTS,
  fallBack,
  initialLane,
  waitUntil,
  withTimeout,
  type LaneState,
} from "./lanes";
import {
  STAGED_SENTINEL,
  completeFix,
  stagedSentinel,
  type SentinelMarks,
  type SentinelView,
} from "./stagedSentinel";

const TICKER_LENGTH = 8;
/** A dropped stream that brings no snapshot within this long puts the lane on staged. */
export const STREAM_GRACE_MS = 3_000;

/** The stage's incident: the eSIM fault at Nova Mobile (rule INV-04). */
export function findStageIncident(
  s: SentinelSnapshot | undefined,
): SentinelIncident | undefined {
  return s?.incidents.find(
    (i) =>
      i.ruleId === "INV-04" &&
      i.ownerAggregatorId === STAGED_SENTINEL.ownerAggregatorId,
  );
}

/** The live snapshot as the stage shows it. */
export function adaptSentinel(s: SentinelSnapshot): SentinelView {
  const inc = findStageIncident(s);
  const row = inc?.cohortComparison.find((r) => r.isIncidentCohort);
  return {
    subscribers: s.live.subscribers,
    eventsPerSecond: s.live.eventsPerSecond,
    ticker: s.ticker.slice(0, TICKER_LENGTH).map((l) => ({
      id: l.eventId,
      type: l.type,
      label: l.label ?? "",
      mark: l.mark,
    })),
    incident: inc && {
      id: inc.id,
      ownerAggregatorId:
        inc.ownerAggregatorId ?? STAGED_SENTINEL.ownerAggregatorId,
      count: inc.count,
      cohortLabel: row?.label ?? { en: inc.cohortKey, ar: inc.cohortKey },
      rate: row?.rate ?? inc.triangulation.cohort.value ?? 0,
      baseline: row?.baseline ?? inc.triangulation.cohort.baseline ?? 0,
      n: row?.n ?? inc.triangulation.cohort.n ?? 0,
      detectionLatencyMs: inc.detectionLatencyMs,
      linkedChange: inc.linkedChange && {
        summary: inc.linkedChange.summary,
        leadMs: inc.linkedChange.leadMs,
      },
      triangulation: {
        cell: inc.triangulation.cell.state,
        cohort: inc.triangulation.cohort.state,
        line: inc.triangulation.line.state,
      },
      // The policy's blast-radius cap; the snapshot names the reason, not the number.
      cap: STAGED_SENTINEL.cap,
      approvalReasons: inc.remediation.approvalReasons,
      remediation: {
        state: inc.remediation.state,
        total: inc.remediation.total,
        verified: inc.remediation.verified,
        escalated: inc.remediation.escalated,
        approvedBy: inc.remediation.approval?.by,
      },
      humanQueue: s.humanQueue
        .filter((p) => p.incidentId === inc.id)
        .map((p) => p.msisdnMasked),
      sms: inc.notifications.fixed,
      sentByLanguage: {
        ar: inc.notifications.sentByLanguage.fixed.ar ?? 0,
        en: inc.notifications.sentByLanguage.fixed.en ?? 0,
      },
    },
    tiles: {
      latencyMs: s.metrics.detectionP50Ms,
      affected: s.metrics.affectedCustomers,
      contacts: s.counters.inboundContacts,
      tickets: s.counters.ticketsOpened,
      avoided: s.metrics.contactsDeflected,
      valueSar: s.metrics.preventedValueSar,
      costPerContactSar: s.assumptions.costPerContactSar,
    },
  };
}

export interface SentinelDriver {
  view: SentinelView;
  lane: LaneState;
  /** A snapshot has arrived since the last reset (always false when staged from the start). */
  connected: boolean;
  /** Reset Sentinel for a new run. Resolves once the lane knows whether it is live. */
  prepare(): Promise<void>;
  /** Plant the eSIM fault (frame 1). Idempotent within a run. */
  ensureInjected(): void;
  /** Approve the 312 fix as the signed-in reviewer (frame 2's press). Idempotent within a run. */
  ensureApproved(): void;
  /**
   * Bring the fix to the end of what has started (a Next press during a reveal): the staged
   * timeline jumps ahead; a live fix still verifying shows its end state until the stream has it.
   */
  settle(): void;
}

const isAlreadyInjected = (err: unknown) =>
  err instanceof DemoApiError && err.code === "already_injected";

/** The backend's Sentinel, or null with no backend (the lane is staged from the start). */
function defaultApi(): SentinelApi | null {
  const url = apiBaseUrl();
  return url ? createSentinelApi(url) : null;
}

export function useSentinelDriver({
  now,
  api: given,
}: {
  now: number;
  /** For tests; defaults to the backend's Sentinel, or none. */
  api?: SentinelApi | null;
}): SentinelDriver {
  const api = useMemo(
    () => (given === undefined ? defaultApi() : given),
    [given],
  );
  const [snapshot, setSnapshot] = useState<SentinelSnapshot>();
  const [lane, setLane] = useState<LaneState>(() => initialLane(api !== null));
  const [marks, setMarks] = useState<SentinelMarks>({});
  // A Next press landed the fix before the live run finished: show its end state meanwhile.
  const [fixSettled, setFixSettled] = useState(false);
  const latest = useRef<{
    snapshot?: SentinelSnapshot;
    lane: LaneState;
    marks: SentinelMarks;
    run: number;
  }>({ lane, marks, run: 0 });

  const updateLane = useCallback((reason: string) => {
    const next = fallBack(latest.current.lane, reason);
    latest.current.lane = next;
    setLane(next);
  }, []);
  const updateMarks = useCallback((patch: Partial<SentinelMarks>) => {
    const next = { ...latest.current.marks, ...patch };
    latest.current.marks = next;
    setMarks(next);
  }, []);
  const take = useCallback((s: SentinelSnapshot) => {
    latest.current.snapshot = s;
    setSnapshot(s);
  }, []);

  useEffect(() => {
    if (!api) return;
    let lost: ReturnType<typeof setTimeout> | undefined;
    const close = api.subscribe(
      (s) => {
        clearTimeout(lost);
        lost = undefined;
        take(s);
      },
      undefined,
      (_e, connectionLost) => {
        if (!connectionLost || lost) return;
        const seen = latest.current.snapshot;
        lost = setTimeout(() => {
          lost = undefined;
          if (latest.current.snapshot === seen) updateLane("stream lost");
        }, STREAM_GRACE_MS);
      },
    );
    return () => {
      clearTimeout(lost);
      close();
    };
  }, [api, take, updateLane]);

  const prepare = useCallback(async () => {
    const run = ++latest.current.run;
    const fresh = initialLane(api !== null);
    latest.current.lane = fresh;
    setLane(fresh);
    setFixSettled(false);
    updateMarks({ injectedAt: undefined, approvedAt: undefined });
    if (!api) return;
    try {
      const s = await withTimeout(
        api.reset(),
        TIMEOUTS.sentinelReset,
        "Sentinel reset",
      );
      if (run === latest.current.run) take(s);
    } catch (err) {
      if (run === latest.current.run) updateLane(`reset: ${String(err)}`);
    }
  }, [api, take, updateLane, updateMarks]);

  const ensureInjected = useCallback(() => {
    if (latest.current.marks.injectedAt !== undefined) return;
    const run = latest.current.run;
    updateMarks({ injectedAt: Date.now() });
    if (!api || latest.current.lane.mode !== "live") return;
    void (async () => {
      try {
        await withTimeout(api.inject("esim"), TIMEOUTS.inject, "inject");
      } catch (err) {
        if (!isAlreadyInjected(err)) {
          if (run === latest.current.run) updateLane(`inject: ${String(err)}`);
          return;
        }
      }
      const seen = await waitUntil(
        () => findStageIncident(latest.current.snapshot) !== undefined,
        TIMEOUTS.inject,
        { cancelled: () => run !== latest.current.run },
      );
      if (!seen && run === latest.current.run)
        updateLane("incident not visible");
    })();
  }, [api, updateLane, updateMarks]);

  const ensureApproved = useCallback(() => {
    if (latest.current.marks.approvedAt !== undefined) return;
    const run = latest.current.run;
    updateMarks({ approvedAt: Date.now() });
    if (!api || latest.current.lane.mode !== "live") return;
    const state = () =>
      findStageIncident(latest.current.snapshot)?.remediation.state;
    const cancelled = () => run !== latest.current.run;
    const fail = (reason: string) => {
      if (!cancelled()) updateLane(reason);
    };
    void (async () => {
      // The incident may still be on its way from the inject.
      const present = await waitUntil(
        () => state() !== undefined,
        TIMEOUTS.inject,
        { cancelled },
      );
      const incident = findStageIncident(latest.current.snapshot);
      if (!present || !incident) return fail("no incident to approve");
      if (state() === "awaiting_approval") {
        try {
          await withTimeout(
            api.approve(incident.id, CURRENT_REVIEWER),
            TIMEOUTS.approveRunning,
            "approve",
          );
        } catch (err) {
          // 409: already approved (a second tab, a repeated press). The stream says what's true.
          if (!(err instanceof DemoApiError && err.status === 409))
            return fail(`approve: ${String(err)}`);
        }
      }
      const running = await waitUntil(
        () => state() === "running" || state() === "done",
        TIMEOUTS.approveRunning,
        { cancelled },
      );
      if (!running) return fail("fix not running");
      const done = await waitUntil(() => state() === "done", TIMEOUTS.fixDone, {
        cancelled,
      });
      if (!done) fail("fix not done");
    })();
  }, [api, updateLane, updateMarks]);

  const settle = useCallback(() => {
    const { approvedAt } = latest.current.marks;
    if (approvedAt !== undefined) setFixSettled(true);
    if (approvedAt !== undefined)
      updateMarks({
        approvedAt: Math.min(approvedAt, Date.now() - STAGED_SENTINEL.fixMs),
      });
  }, [updateMarks]);

  const view = useMemo(
    () =>
      lane.mode === "live" && snapshot
        ? fixSettled
          ? completeFix(adaptSentinel(snapshot))
          : adaptSentinel(snapshot)
        : stagedSentinel(marks, now),
    [lane.mode, snapshot, marks, now, fixSettled],
  );

  return {
    view,
    lane,
    connected: snapshot !== undefined,
    prepare,
    ensureInjected,
    ensureApproved,
    settle,
  };
}
