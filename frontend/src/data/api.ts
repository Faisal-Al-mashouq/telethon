// The remote adapter: sends Commands to the FastAPI backend and follows its snapshot stream.

import type { Command } from "./commands";
import type { DemoData } from "./state";

/** A snapshot and the server's revision for it; undefined when the server didn't say. */
export interface Snapshot {
  data: DemoData;
  revision: number | undefined;
}

export interface DemoApi {
  /** Apply one command on the server; resolves with the snapshot after it. */
  send(cmd: Command): Promise<Snapshot>;
  /**
   * Follow the server's snapshots, reconnecting on its own. onError hears a malformed snapshot
   * (`connectionLost` false) and every dropped connection or failed reconnect (true).
   * Returns a function that closes the stream for good.
   */
  subscribe(
    onData: (data: DemoData, revision: number | undefined) => void,
    onError?: (e: unknown, connectionLost: boolean) => void,
  ): () => void;
}

/**
 * A failed request. `status` is the HTTP status, or 0 when no answer came back. `timedOut` is true
 * when the request was given up on while waiting: the server may still have applied it.
 */
export class DemoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly timedOut = false,
    /** The server's machine-readable reason, when it gives one (`demo_full`). */
    readonly code?: string,
  ) {
    super(message);
    this.name = "DemoApiError";
  }
}

/** The response header and SSE event id that carry the state revision. */
export const REVISION_HEADER = "X-State-Revision";

const DEFAULT_TIMEOUT_MS = 15_000;
/** EventSource.CLOSED, spelled out so a test double needn't define it. */
const STREAM_CLOSED = 2;
const RECONNECT_FIRST_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/** The backend's base URL, or undefined to run the built-in local engine. The only read of this variable. */
export function apiBaseUrl(): string | undefined {
  // Spelled out in full so Next inlines it into the client bundle.
  const url = process.env.NEXT_PUBLIC_CASERELAY_API_URL?.trim();
  return url ? url : undefined;
}

/** A revision as the server sends it: a non-negative whole number, else unknown. */
export function parseRevision(
  raw: string | null | undefined,
): number | undefined {
  const text = raw?.trim();
  if (!text || !/^\d+$/.test(text)) return undefined;
  const n = Number(text);
  return Number.isSafeInteger(n) ? n : undefined;
}

/**
 * Who the browser is: staff (and the presenter) get the whole demo; the customer's chat gets only
 * its own view, with orders named by opaque handles, through the backend's /api/customer routes.
 */
export type Audience = "staff" | "customer";

export function createDemoApi(
  baseUrl: string,
  deps: {
    fetch?: typeof fetch;
    EventSource?: typeof EventSource;
    timeoutMs?: number;
    audience?: Audience;
  } = {},
): DemoApi {
  const root = `${baseUrl.replace(/\/+$/, "")}/api${deps.audience === "customer" ? "/customer" : ""}`;
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    async send(cmd) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), timeoutMs);
      let res: Response;
      try {
        res = await doFetch(`${root}/commands`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cmd),
          signal: abort.signal,
        });
      } catch (err) {
        if (abort.signal.aborted)
          throw new DemoApiError(
            `Backend didn't answer within ${timeoutMs} ms: ${String(err)}`,
            0,
            true,
          );
        throw new DemoApiError(`Backend unreachable: ${String(err)}`, 0);
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) throw await errorFrom(res);
      return {
        data: (await res.json()) as DemoData,
        revision: parseRevision(res.headers.get(REVISION_HEADER)),
      };
    },

    subscribe(onData, onError) {
      const Source = deps.EventSource ?? EventSource;
      let source: EventSource | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let delay = RECONNECT_FIRST_MS;
      let stopped = false;

      const open = () => {
        const s = new Source(`${root}/stream`);
        source = s;
        s.addEventListener("snapshot", (e) => {
          const event = e as MessageEvent<string>;
          let data: DemoData;
          try {
            data = JSON.parse(event.data) as DemoData;
          } catch (err) {
            onError?.(err, false);
            return;
          }
          delay = RECONNECT_FIRST_MS;
          onData(data, parseRevision(event.lastEventId));
        });
        s.onerror = (e) => {
          onError?.(e, true);
          // The browser retries on its own unless the server refused the stream outright.
          if (stopped || s.readyState !== STREAM_CLOSED) return;
          s.close();
          retry = setTimeout(open, delay);
          delay = Math.min(delay * 2, RECONNECT_MAX_MS);
        };
      };

      open();
      return () => {
        stopped = true;
        clearTimeout(retry);
        source?.close();
      };
    },
  };
}

/** The DemoApiError for a non-2xx response: the server's `detail` and `code` when it sent them. */
export async function errorFrom(res: Response): Promise<DemoApiError> {
  let detail: unknown;
  let code: unknown;
  try {
    ({ detail, code } = (await res.json()) as {
      detail?: unknown;
      code?: unknown;
    });
  } catch {
    detail = undefined;
  }
  const message =
    typeof detail === "string"
      ? detail
      : detail !== undefined
        ? JSON.stringify(detail)
        : `Request failed with status ${res.status}`;
  return new DemoApiError(
    message,
    res.status,
    false,
    typeof code === "string" ? code : undefined,
  );
}
