// L1's investigation of a case, from the backend: the read-only tool calls it made and its verdict.
// Only with a backend (NEXT_PUBLIC_CASERELAY_API_URL); without one the console shows the scenario's
// scripted steps as before.

import { apiBaseUrl } from "@/data/api";
import type { OwnerKind } from "@/data/types";

export interface L1ToolCall {
  id: string;
  tool: string;
  args: Record<string, string | number>;
  /** The ID a verdict cites: a trace, a log line, a runbook... */
  ref: string;
  /** One line on what the call found. */
  finding: string;
  /** It found something worth citing. */
  signal: boolean;
  error?: boolean;
  /** Why the model asked for it; absent for a rigged call. */
  reason?: string;
  /** Milliseconds after the case's investigation started. */
  atMs: number;
}

export interface L1RunVerdict {
  owner: OwnerKind;
  aggregatorId?: string;
  confidence: number;
  summary: string;
  evidence: string[];
  gated: boolean;
  matchesCase: boolean;
}

export interface L1Run {
  caseId: string;
  scenarioId: number;
  /** "model": an LLM chose the calls. "rigged": the scenario's scripted calls. */
  mode: "model" | "rigged";
  model?: string;
  status: "running" | "done";
  calls: L1ToolCall[];
  verdict?: L1RunVerdict;
  /** Why the rigged L1 took over from the model. */
  fallback?: string;
}

const TIMEOUT_MS = 8_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function isCall(c: unknown): c is L1ToolCall {
  return (
    isObject(c) &&
    typeof c.id === "string" &&
    typeof c.tool === "string" &&
    isObject(c.args) &&
    typeof c.ref === "string" &&
    typeof c.finding === "string" &&
    typeof c.signal === "boolean" &&
    typeof c.atMs === "number"
  );
}

function isVerdict(v: unknown): v is L1RunVerdict {
  return (
    isObject(v) &&
    typeof v.owner === "string" &&
    typeof v.confidence === "number" &&
    typeof v.summary === "string" &&
    Array.isArray(v.evidence) &&
    v.evidence.every((r) => typeof r === "string")
  );
}

/** The backend's investigation, or null when it isn't one the console can show. */
export function parseL1Run(body: unknown): L1Run | null {
  if (!isObject(body)) return null;
  const { caseId, mode, status, calls, verdict } = body;
  if (typeof caseId !== "string") return null;
  if (mode !== "model" && mode !== "rigged") return null;
  if (status !== "running" && status !== "done") return null;
  if (!Array.isArray(calls) || !calls.every(isCall)) return null;
  if (verdict !== undefined && !isVerdict(verdict)) return null;
  return body as unknown as L1Run;
}

/** The calls the engine's clock has reached, `elapsedMs` into the investigation. */
export function visibleCalls(run: L1Run, elapsedMs: number): L1ToolCall[] {
  return run.calls.filter((c) => c.atMs <= elapsedMs);
}

/** The case's investigation from the backend, or null (no backend, or it failed). Never throws. */
export async function fetchL1Run(
  caseId: string,
  deps: { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<L1Run | null> {
  const base = ("baseUrl" in deps ? deps.baseUrl : apiBaseUrl())?.replace(
    /\/+$/,
    "",
  );
  if (!base) return null;
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deps.timeoutMs ?? TIMEOUT_MS);
  try {
    const res = await doFetch(
      `${base}/api/cases/${encodeURIComponent(caseId)}/investigation`,
      { signal: abort.signal },
    );
    if (res.status !== 200) return null;
    return parseL1Run(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
