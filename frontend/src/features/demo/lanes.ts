// The stage's two lanes, Sentinel and the relay, are each live or staged for a whole run. A lane
// starts live when there is something to drive (Sentinel needs the backend; the relay also runs on
// the browser's own engine) and falls back to its staged timeline, for the rest of the run, the
// first time a call fails or runs out of time. It never flips back before the next reset, so live
// and staged numbers never mix on screen (DEMO-FLOW.md §2.3).

export type LaneMode = "live" | "staged";
export type LaneId = "sentinel" | "relay";

export interface LaneState {
  mode: LaneMode;
  /** Why it fell back: for the presenter's tooltip and the walk script's log, never the audience. */
  reason?: string;
}

export function initialLane(liveAvailable: boolean): LaneState {
  return liveAvailable
    ? { mode: "live" }
    : { mode: "staged", reason: "no backend" };
}

/** Sticky: a staged lane stays staged, and keeps the first reason it fell back for. */
export function fallBack(lane: LaneState, reason: string): LaneState {
  return lane.mode === "staged" ? lane : { mode: "staged", reason };
}

/** How long each live step may take before its lane shows the staged end state instead (§2.3). */
export const TIMEOUTS = {
  sentinelReset: 4_000,
  inject: 4_000,
  approveRunning: 3_000,
  fixDone: 15_000,
  relayReset: 3_000,
  escalate: 3_000,
  l1Verdict: 25_000,
  relayApprove: 3_000,
  partnerFixed: 30_000,
} as const;

export class LaneTimeout extends Error {
  constructor(readonly what: string) {
    super(`${what} timed out`);
    this.name = "LaneTimeout";
  }
}

/** The promise, or a LaneTimeout after `ms`. The timer never outlives the race. */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  what: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LaneTimeout(what)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Resolves true as soon as `check()` holds, false once `ms` pass without it. Polls every
 * `everyMs`; `cancelled()` stops it early (resolving false), e.g. when the run is reset.
 */
export function waitUntil(
  check: () => boolean,
  ms: number,
  {
    everyMs = 100,
    cancelled = () => false,
  }: { everyMs?: number; cancelled?: () => boolean } = {},
): Promise<boolean> {
  return new Promise((resolve) => {
    const started = Date.now();
    const poll = () => {
      // A check that throws reads as "never ready": the caller falls back instead of hanging.
      try {
        if (cancelled()) return resolve(false);
        if (check()) return resolve(true);
      } catch {
        return resolve(false);
      }
      if (Date.now() - started >= ms) return resolve(false);
      setTimeout(poll, everyMs);
    };
    poll();
  });
}

/** Ease-out from 0 to 1 over `durationMs`: how staged counters rise. */
export function easeOut(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return 1;
  if (elapsedMs <= 0) return 0;
  const x = elapsedMs / durationMs;
  return 1 - (1 - x) ** 3;
}
