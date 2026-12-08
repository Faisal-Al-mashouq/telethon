"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl } from "@/data/api";
import { fetchL1Run, type L1Run } from "./l1Run";

export const L1_POLL_MS = 1000;

type Fetcher = (caseId: string) => Promise<L1Run | null>;

const defaultFetcher = (): Fetcher | null =>
  apiBaseUrl() ? (id) => fetchL1Run(id) : null;

/**
 * L1's investigation of the case, polled from the backend while L1 works (`live`, or the run
 * hasn't finished). Undefined until it arrives, and always without a backend (`fetcher` null).
 */
export function useL1Run(
  caseId: string | undefined,
  live: boolean,
  fetcher: Fetcher | null = defaultFetcher(),
): L1Run | undefined {
  const [state, setState] = useState<{ caseId: string; run: L1Run } | null>(
    null,
  );
  const run = state && state.caseId === caseId ? state.run : undefined;
  const settled = run?.status === "done" && !live;
  const enabled = fetcher !== null;

  useEffect(() => {
    if (!caseId || settled || !fetcher) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Each request waits for the one before: a slow server gets one at a time, not one a second.
    const load = async () => {
      const next = await fetcher(caseId);
      if (stopped) return;
      if (next && next.caseId === caseId) setState({ caseId, run: next });
      timer = setTimeout(() => void load(), L1_POLL_MS);
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // The fetcher is fixed for the page's life; only the case and whether to keep polling matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, settled, enabled]);

  return run;
}
