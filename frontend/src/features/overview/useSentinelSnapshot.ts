"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl } from "@/data/api";
import {
  createSentinelApi,
  type SentinelApi,
} from "@/features/sentinel/sentinelApi";
import type { SentinelSnapshot } from "@/features/sentinel/types";

/** The backend's Sentinel, or undefined in local mode, where Sentinel can't run. */
export const sentinelBackend: Pick<SentinelApi, "state"> | undefined = (() => {
  const url = apiBaseUrl();
  return url ? createSentinelApi(url) : undefined;
})();

/**
 * Overview's read-only window on Sentinel (DESIGN.md §9). Polls GET /state, so it never opens a
 * second stream beside the Sentinel page's. Undefined without a backend, before the first
 * answer, and whenever the server can't be reached: the screen hides Sentinel rather than show 0.
 */
export function useSentinelSnapshot(
  api: Pick<SentinelApi, "state"> | undefined = sentinelBackend,
  intervalMs = 5_000,
): SentinelSnapshot | undefined {
  const [snapshot, setSnapshot] = useState<SentinelSnapshot>();

  useEffect(() => {
    if (!api) return;
    let live = true;
    const load = () =>
      api.state().then(
        (s) => {
          if (live) setSnapshot(s);
        },
        () => {
          if (live) setSnapshot(undefined);
        },
      );
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, intervalMs]);

  return api ? snapshot : undefined;
}
