// Talks to the backend's Sentinel routes (/api/sentinel/*) and follows its snapshot stream.
// The base URL comes from apiBaseUrl() in @/data/api, the app's only read of the environment.

import { DemoApiError, errorFrom } from "@/data/api";
import type {
  DefectId,
  Playbook,
  PlaybookId,
  PreCase,
  SentinelIncident,
  SentinelNotice,
  SentinelSnapshot,
} from "./types";

export interface InjectReply {
  defect: DefectId;
  events: number;
  at: number;
}

export interface SentinelApi {
  state(): Promise<SentinelSnapshot>;
  inject(defect: DefectId): Promise<InjectReply>;
  reset(): Promise<SentinelSnapshot>;
  approve(incidentId: string, by: string): Promise<SentinelIncident>;
  setPlaybook(id: PlaybookId, enabled: boolean): Promise<Playbook>;
  reject(precaseId: string, by: string): Promise<PreCase>;
  /**
   * Follow the stream, reconnecting on its own. onError hears an unreadable event
   * (`connectionLost` false) and every dropped connection (true). Returns a function that closes it.
   */
  subscribe(
    onSnapshot: (snapshot: SentinelSnapshot) => void,
    onNotice?: (notice: SentinelNotice) => void,
    onError?: (e: unknown, connectionLost: boolean) => void,
  ): () => void;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const STREAM_CLOSED = 2;
const RECONNECT_FIRST_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const NOTICE_TYPES: SentinelNotice["type"][] = [
  "precase.opened",
  "incident.opened",
  "action.executed",
  "case.verified",
  "case.escalated",
];

export function createSentinelApi(
  baseUrl: string,
  deps: {
    fetch?: typeof fetch;
    EventSource?: typeof EventSource;
    timeoutMs?: number;
  } = {},
): SentinelApi {
  const root = `${baseUrl.replace(/\/+$/, "")}/api/sentinel`;
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  /** GET `path`, or POST it when `post` is given (`{}` for an empty body). */
  async function request<T>(path: string, post?: object): Promise<T> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(
        `${root}${path}`,
        post === undefined
          ? { signal: abort.signal }
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(post),
              signal: abort.signal,
            },
      );
    } catch (err) {
      if (abort.signal.aborted)
        throw new DemoApiError(
          `Sentinel didn't answer within ${timeoutMs} ms: ${String(err)}`,
          0,
          true,
        );
      throw new DemoApiError(`Sentinel unreachable: ${String(err)}`, 0);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw await errorFrom(res);
    return (await res.json()) as T;
  }

  const id = encodeURIComponent;

  return {
    state: () => request("/state"),
    inject: (defect) => request("/demo/inject", { defect }),
    reset: () => request("/demo/reset", {}),
    approve: (incidentId, by) =>
      request(`/incidents/${id(incidentId)}/playbook`, { approvedBy: by }),
    setPlaybook: (playbookId, enabled) =>
      request(`/playbooks/${id(playbookId)}/kill-switch`, { enabled }),
    reject: (precaseId, by) =>
      request(`/precases/${id(precaseId)}/reject`, { by }),

    subscribe(onSnapshot, onNotice, onError) {
      const Source = deps.EventSource ?? EventSource;
      let source: EventSource | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let delay = RECONNECT_FIRST_MS;
      let stopped = false;

      const parse = (e: Event): unknown => {
        try {
          return JSON.parse((e as MessageEvent<string>).data);
        } catch (err) {
          onError?.(err, false);
          return undefined;
        }
      };

      const open = () => {
        const s = new Source(`${root}/stream`);
        source = s;
        s.addEventListener("snapshot", (e) => {
          const snapshot = parse(e);
          if (snapshot === undefined) return;
          delay = RECONNECT_FIRST_MS;
          onSnapshot(snapshot as SentinelSnapshot);
        });
        for (const type of NOTICE_TYPES) {
          s.addEventListener(type, (e) => {
            const data = parse(e);
            if (data === undefined) return;
            onNotice?.({ ...(data as object), type } as SentinelNotice);
          });
        }
        s.onerror = (e) => {
          onError?.(e, true);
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
