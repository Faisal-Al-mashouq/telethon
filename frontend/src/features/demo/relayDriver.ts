"use client";

// Drives the relay for the stage through the demo store, as staff: reset, open Hana's case, add
// the 20 other customers with the same fault, approve, and follow Nova's agent to the fix. Live on
// the backend, or on the browser's own engine with no backend; the first failed or late step puts
// the lane on the staged timeline for the rest of the run.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scenarios } from "@/data/scenarios";
import { stageAt } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import { useL1Run } from "@/features/console/useL1Run";
import type { L1Run } from "@/features/console/l1Run";
import { useDemo, type ActionResult } from "@/store/demo";
import {
  TIMEOUTS,
  fallBack,
  initialLane,
  waitUntil,
  withTimeout,
  type LaneState,
} from "./lanes";
import {
  STAGED_CALLS,
  STAGED_RELAY,
  formatArgs,
  stagedRelay,
  type PartnerStepView,
  type RelayMarks,
  type RelayView,
} from "./stagedRelay";

/** What Hana typed, and the order it is about: the 5G eSIM, Scenario 5 at Nova. */
export const HANA = {
  orderId: "ORD-77812",
  text: "الشريحة الإلكترونية ما تنزل",
  locale: "ar",
  channel: "chat",
} as const;
export const SPAWN = { count: 20, scenarioId: 5 } as const;

const AGENT_STEP_KINDS = new Set<PartnerStepView["kind"]>([
  "acknowledged",
  "status",
  "fix",
]);

/** The relay's live data, for Hana's case, as the stage shows it. Undefined until the case exists. */
export function adaptRelay(
  d: DemoData,
  caseId: string | undefined,
  run: L1Run | undefined,
  now: number,
): RelayView | undefined {
  const c = caseId ? d.cases[caseId] : undefined;
  if (!c) return undefined;
  const incident = c.incidentId ? d.incidents[c.incidentId] : undefined;
  const group = incident?.caseIds ?? [c.id];
  const approved = c.actions.find((a) => a.kind === "approved");
  const acId = incident?.aggregatorCaseId ?? c.aggregatorCaseId;
  const ac = acId ? d.aggregatorCases[acId] : undefined;
  const steps: PartnerStepView[] = (ac?.thread ?? [])
    .filter(
      (m) =>
        (m.from === "agent" || m.from === "aggregator") &&
        m.kind !== undefined &&
        AGENT_STEP_KINDS.has(m.kind as PartnerStepView["kind"]),
    )
    .map((m) => ({
      id: m.id,
      kind: m.kind as PartnerStepView["kind"],
      body: m.body,
      at: m.at,
    }));
  const fixStep = steps.find((s) => s.kind === "fix");
  const fixedAt = fixStep?.at ?? ac?.stoppedAt;
  const inGroup = new Set(group);
  const told = new Set(
    d.notifications
      .filter((n) => n.kind === "fixed" && inGroup.has(n.caseId))
      .map((n) => n.caseId),
  ).size;
  const calls = run?.calls.length
    ? run.calls.map((call) => ({
        id: call.id,
        tool: call.tool,
        args: formatArgs(call.args),
        finding: call.finding,
        signal: call.signal,
      }))
    : [...STAGED_CALLS];

  return {
    caseId: c.id,
    calls,
    verdict: {
      confidence: c.verdict.confidence,
      ownerAggregatorId:
        c.verdict.aggregatorId ?? STAGED_RELAY.ownerAggregatorId,
      title: c.verdict.title,
    },
    peers: scenarios[c.scenarioId].evidence.peers?.rows ?? [],
    reviewable: stageAt(c, now) !== "investigating",
    customers: group.length,
    approval: approved
      ? { state: "approved", by: approved.by, at: approved.at }
      : c.stage === "with_owner" || c.stage === "fixed"
        ? { state: "approved" }
        : { state: "waiting" },
    partner: ac
      ? {
          status: ac.status,
          sentAt: ac.sentAt,
          slaDueAt: ac.slaDueAt,
          steps,
          fixedInMs:
            ac.status === "fixed" && fixedAt !== undefined
              ? fixedAt - ac.sentAt
              : undefined,
        }
      : { status: "none", steps: [] },
    updates: d.notifications
      .filter((n) => n.caseId === c.id)
      .sort((a, b) => a.at - b.at)
      .map((n) => ({
        id: n.id,
        kind: n.kind,
        body: n.body,
        locale: n.locale,
        at: n.at,
      })),
    told,
  };
}

/** The one-off actions a run has taken. */
export interface RelayProgress {
  spawned?: boolean;
  approved?: boolean;
}

export interface RelayDriver {
  view: RelayView;
  lane: LaneState;
  /** An approval was asked for before L1 finished; it is sent the moment L1 does. */
  approvalQueued: boolean;
  /** Reset the relay and open Hana's case. Resolves once the case exists (or the lane fell back). */
  prepare(): Promise<void>;
  /** What this run has already done, saved with it so a reload never repeats it. */
  progress: RelayProgress;
  /**
   * Pick up the run prepared earlier in this tab (a reload): no reset, Hana's case as it stands.
   * What it had already done (the 20 spawned, the approval) is not done again: the backend's
   * spawn isn't idempotent, so a second one would grow Hana's group from 21 to 41.
   */
  resume(preparedAt: number, done?: RelayProgress): void;
  /** Add the 20 other customers with the same fault (frame 5). Idempotent within a run. */
  ensureSpawned(): void;
  /** L2 approves Hana's case (frame 6's A A or Next). Idempotent within a run. */
  approve(): void;
  /** Bring the staged timeline to the end of what has started (a Next press during a reveal). */
  settle(): void;
}

/** Waits for a store action: at once locally, or the server's answer within `ms`. */
async function applied(result: ActionResult, ms: number, what: string) {
  if (!result) return;
  const ok = await withTimeout(result, ms, what);
  if (!ok) throw new Error(`${what} was refused`);
}

export function useRelayDriver({ now }: { now: number }): RelayDriver {
  const data = useDemo((s) => s.data);
  const [lane, setLane] = useState<LaneState>(() => initialLane(true));
  const [marks, setMarks] = useState<RelayMarks>({});
  const [heldCaseId, setCaseId] = useState<string>();
  // A store that loads after the resume (remote: the first snapshot) still finds Hana's case.
  const caseId =
    heldCaseId ??
    (marks.preparedAt !== undefined ? data.chat.caseId : undefined);
  const [queued, setQueued] = useState(false);
  const latest = useRef({ lane, marks, run: 0, approving: false });
  // L1's tool calls on Hana's case, from the backend (none locally): polled until L1 finishes.
  const run = useL1Run(lane.mode === "live" ? caseId : undefined, false);

  const updateLane = useCallback((reason: string) => {
    const next = fallBack(latest.current.lane, reason);
    latest.current.lane = next;
    setLane(next);
  }, []);
  const updateMarks = useCallback((patch: Partial<RelayMarks>) => {
    const next = { ...latest.current.marks, ...patch };
    latest.current.marks = next;
    setMarks(next);
  }, []);
  const caseOf = () => {
    const d = useDemo.getState().data;
    const id = d.chat.caseId;
    return id ? d.cases[id] : undefined;
  };

  const prepare = useCallback(async () => {
    const r = ++latest.current.run;
    latest.current.approving = false;
    const fresh = initialLane(true);
    latest.current.lane = fresh;
    setLane(fresh);
    setQueued(false);
    setCaseId(undefined);
    updateMarks({
      preparedAt: undefined,
      spawnedAt: undefined,
      approvedAt: undefined,
    });
    const cancelled = () => r !== latest.current.run;
    try {
      const store = useDemo.getState();
      await applied(store.reset(), TIMEOUTS.relayReset, "relay reset");
      await applied(
        useDemo.getState().escalate({ ...HANA }),
        TIMEOUTS.escalate,
        "escalate",
      );
      if (cancelled()) return;
      const id = useDemo.getState().data.chat.caseId;
      if (!id) throw new Error("no case after escalate");
      setCaseId(id);
    } catch (err) {
      if (!cancelled()) updateLane(String(err));
    } finally {
      if (!cancelled()) updateMarks({ preparedAt: Date.now() });
    }
    if (cancelled() || latest.current.lane.mode !== "live") return;
    // L1 takes ~12 s; past its budget the stage stops waiting for it.
    void waitUntil(
      () => {
        const c = caseOf();
        return c !== undefined && stageAt(c, Date.now()) !== "investigating";
      },
      TIMEOUTS.l1Verdict,
      { cancelled, everyMs: 250 },
    ).then((ok) => {
      if (!ok && !cancelled()) updateLane("L1 verdict late");
    });
  }, [updateLane, updateMarks]);

  const resume = useCallback(
    (preparedAt: number, done: RelayProgress = {}) => {
      updateMarks({
        preparedAt,
        ...(done.spawned ? { spawnedAt: preparedAt } : {}),
        ...(done.approved ? { approvedAt: preparedAt } : {}),
      });
      const id = useDemo.getState().data.chat.caseId;
      if (id) setCaseId(id);
    },
    [updateMarks],
  );

  const ensureSpawned = useCallback(() => {
    if (latest.current.marks.spawnedAt !== undefined) return;
    const r = latest.current.run;
    updateMarks({ spawnedAt: Date.now() });
    if (latest.current.lane.mode !== "live") return;
    void applied(
      useDemo.getState().spawn(SPAWN.count, SPAWN.scenarioId),
      TIMEOUTS.escalate,
      "spawn",
    ).catch((err) => {
      if (r === latest.current.run) updateLane(String(err));
    });
  }, [updateLane, updateMarks]);

  const send = useCallback(() => {
    if (latest.current.approving) return;
    latest.current.approving = true;
    setQueued(false);
    const r = latest.current.run;
    const cancelled = () => r !== latest.current.run;
    const id = caseOf()?.id;
    void (async () => {
      try {
        if (!id) throw new Error("no case to approve");
        await applied(
          useDemo.getState().approve(id),
          TIMEOUTS.relayApprove,
          "approve",
        );
      } catch (err) {
        if (!cancelled()) updateLane(String(err));
        return;
      }
      const fixed = await waitUntil(
        () => {
          const d = useDemo.getState().data;
          const view = adaptRelay(d, id, undefined, Date.now());
          return view?.partner.status === "fixed";
        },
        TIMEOUTS.partnerFixed,
        { cancelled, everyMs: 250 },
      );
      if (!fixed && !cancelled()) updateLane("partner fix late");
    })();
  }, [updateLane]);

  const approve = useCallback(() => {
    if (latest.current.marks.approvedAt !== undefined) return;
    const t = Date.now();
    const { preparedAt } = latest.current.marks;
    // Staged: the approval lands when L1 has finished, as the live one would.
    updateMarks({
      approvedAt: Math.max(t, (preparedAt ?? t) + STAGED_RELAY.l1DoneMs),
    });
    if (latest.current.lane.mode !== "live") return;
    const c = caseOf();
    if (c && stageAt(c, t) !== "investigating") send();
    else setQueued(true);
  }, [send, updateMarks]);

  const liveView = useMemo(
    () =>
      lane.mode === "live" ? adaptRelay(data, caseId, run, now) : undefined,
    [lane.mode, data, caseId, run, now],
  );

  // An approval asked for while L1 was still working goes out the moment it finishes.
  const reviewable = liveView?.reviewable ?? false;
  useEffect(() => {
    if (queued && reviewable && lane.mode === "live") send();
  }, [queued, reviewable, lane.mode, send]);

  const settle = useCallback(() => {
    const t = Date.now();
    const m = latest.current.marks;
    updateMarks({
      preparedAt:
        m.preparedAt === undefined
          ? undefined
          : Math.min(m.preparedAt, t - STAGED_RELAY.l1DoneMs),
      spawnedAt:
        m.spawnedAt === undefined
          ? undefined
          : Math.min(m.spawnedAt, t - STAGED_RELAY.groupingMs),
      approvedAt:
        m.approvedAt === undefined
          ? undefined
          : Math.min(m.approvedAt, t - STAGED_RELAY.fixMs),
    });
  }, [updateMarks]);

  const view = useMemo(
    () => liveView ?? stagedRelay(marks, now),
    [liveView, marks, now],
  );

  return {
    view,
    lane,
    approvalQueued:
      lane.mode === "live"
        ? queued
        : marks.approvedAt !== undefined && marks.approvedAt > now,
    progress: {
      spawned: marks.spawnedAt !== undefined,
      approved: marks.approvedAt !== undefined,
    },
    prepare,
    resume,
    ensureSpawned,
    approve,
    settle,
  };
}
