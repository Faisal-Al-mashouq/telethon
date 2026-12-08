"use client";

import { useEffect, useState } from "react";
import { apiBaseUrl } from "@/data/api";

const TIMEOUT_MS = 5_000;

/**
 * The model L0 and L1 call: its name, null when there is none (no key, so L0 is rule-based and
 * L1 scripted), or undefined while unknown.
 */
export type AgentModel = string | null | undefined;

/** Asks the backend's health check. No backend means the local engine: no model. Never throws. */
export async function fetchAgentModel(
  deps: { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<AgentModel> {
  const base = ("baseUrl" in deps ? deps.baseUrl : apiBaseUrl())?.replace(
    /\/+$/,
    "",
  );
  if (!base) return null;
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deps.timeoutMs ?? TIMEOUT_MS);
  try {
    const res = await doFetch(`${base}/api/health`, { signal: abort.signal });
    if (res.status !== 200) return undefined;
    const body: unknown = await res.json();
    const model =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).model
        : undefined;
    return typeof model === "string" || model === null ? model : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

type Fetcher = () => Promise<AgentModel>;

const defaultFetcher = (): Fetcher | null =>
  apiBaseUrl() ? () => fetchAgentModel() : null;

/** The agents' model, asked once per page. Null at once without a backend. */
export function useAgentModel(
  fetcher: Fetcher | null = defaultFetcher(),
): AgentModel {
  const [model, setModel] = useState<AgentModel>(fetcher ? undefined : null);
  const enabled = fetcher !== null;

  useEffect(() => {
    if (!fetcher) return;
    let stopped = false;
    void fetcher().then((next) => {
      if (!stopped) setModel(next);
    });
    return () => {
      stopped = true;
    };
    // The fetcher is fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return model;
}
