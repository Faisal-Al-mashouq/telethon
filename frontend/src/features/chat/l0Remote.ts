// The model-backed L0 on the backend. It answers the chat's open turns (the customer's first
// words, and questions once a case is open); anything else, or any failure, stays rule-based.
// The server writes its answer into the chat itself: the turn it returns is already there.

import { apiBaseUrl } from "@/data/api";
import type { ChatStep, Locale } from "@/data/types";
import type { L0Turn, NewMessage } from "./conversation";

const TIMEOUT_MS = 10_000;
const WIDGETS = new Set(["phone"]);
const STEPS = new Set<ChatStep>(["phone"]);

/** A backend is set, so its model may answer. Without one the chat runs only on rules. */
export function modelAvailable(): boolean {
  return apiBaseUrl() !== undefined;
}

/** The steps where L0 talks freely, so a model can answer instead of the script. */
export function usesModel(step: ChatStep): boolean {
  return step === "describe" || step === "escalated";
}

function isMessage(m: unknown): m is NewMessage {
  if (typeof m !== "object" || m === null) return false;
  const { from, text, widget } = m as Record<string, unknown>;
  return (
    from === "l0" &&
    typeof text === "string" &&
    text.trim() !== "" &&
    (widget === undefined ||
      (typeof widget === "string" && WIDGETS.has(widget)))
  );
}

/** A turn as the backend sends it, or null when it isn't one the chat can show. */
export function parseTurn(body: unknown): L0Turn | null {
  if (typeof body !== "object" || body === null) return null;
  const { messages, step } = body as Record<string, unknown>;
  if (!Array.isArray(messages) || messages.length === 0) return null;
  if (!messages.every(isMessage)) return null;
  if (step !== undefined && !STEPS.has(step as ChatStep)) return null;
  return {
    messages,
    ...(step === undefined ? {} : { step: step as ChatStep }),
  };
}

/**
 * Asks the backend's L0 to answer: the turn it wrote into the chat, or null when it didn't (no
 * backend, a failure, or not L0's turn) and the rule-based L0 may. Never throws. The server waits
 * at least `delayMs` before its answer lands, so it reads like a person typing.
 */
export async function remoteL0Turn(
  locale: Locale,
  deps: {
    baseUrl?: string;
    fetch?: typeof fetch;
    timeoutMs?: number;
    delayMs?: number;
  } = {},
): Promise<L0Turn | null> {
  const base = ("baseUrl" in deps ? deps.baseUrl : apiBaseUrl())?.replace(
    /\/+$/,
    "",
  );
  if (!base) return null;
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const abort = new AbortController();
  const timer = setTimeout(
    () => abort.abort(),
    (deps.timeoutMs ?? TIMEOUT_MS) + (deps.delayMs ?? 0),
  );
  try {
    const res = await doFetch(`${base}/api/customer/l0/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale,
        ...(deps.delayMs
          ? { delayMs: Math.min(3000, Math.round(deps.delayMs)) }
          : {}),
      }),
      signal: abort.signal,
    });
    if (res.status !== 200) return null;
    return parseTurn(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
