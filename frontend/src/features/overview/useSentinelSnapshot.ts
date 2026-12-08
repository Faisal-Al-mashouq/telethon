"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl } from "@/data/api";
import {
  createSentinelApi,
  type SentinelApi,
} from "@/features/sentinel/sentinelApi";
import type { SentinelSnapshot } from "@/features/sentinel/types";

type StateApi = Pick<SentinelApi, "state">;

/** The backend's Sentinel, or null in local mode, where Sentinel can't run. */
export const sentinelBackend: StateApi | null = (() => {
  const url = apiBaseUrl();
  return url ? createSentinelApi(url) : null;
})();

/**
 * off: local mode. pending: asked, no answer yet (hold Sentinel's place). live: the newest
 * snapshot. lost: the server stopped answering, so the page leaves Sentinel out.
 */
export type SentinelFeed =
  | { status: "off" }
  | { status: "pending" }
  | { status: "live"; snapshot: SentinelSnapshot }
  | { status: "lost" };

/** Polls in a row that may fail before Sentinel is let go: a blip never empties the page. */
export const MISSES_BEFORE_LOST = 3;

/**
 * Overview's read-only window on Sentinel (DESIGN.md §9). Polls GET /state, so it never opens a
 * second stream beside the Sentinel page's. Keeps the last snapshot through a missed poll or two,
 * and skips a tick while a request is still out, so answers can't arrive out of order.
 */
export function useSentinelSnapshot(
  api: StateApi | null,
  intervalMs = 5_000,
): SentinelFeed {
  const [feed, setFeed] = useState<SentinelFeed>({ status: "pending" });

  useEffect(() => {
    if (!api) return;
    let live = true;
    let inFlight = false;
    let misses = 0;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      api.state().then(
        (snapshot) => {
          inFlight = false;
          misses = 0;
          if (live) setFeed({ status: "live", snapshot });
        },
        () => {
          inFlight = false;
          misses += 1;
          if (live && misses >= MISSES_BEFORE_LOST) setFeed({ status: "lost" });
        },
      );
    };
    load();
    const timer = setInterval(load, intervalMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, intervalMs]);

  return api ? feed : { status: "off" };
}
