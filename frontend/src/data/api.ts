// The remote adapter: sends Commands to the FastAPI backend and follows its snapshot stream.

import type { Command } from "./commands";
import type { DemoData } from "./state";

export interface DemoApi {
  /** Apply one command on the server; resolves with the snapshot after it. */
  send(cmd: Command): Promise<DemoData>;
  /** Follow the server's snapshots. Returns a function that closes the stream. */
  subscribe(
    onData: (d: DemoData) => void,
    onError?: (e: unknown) => void,
  ): () => void;
}

/** A non-2xx reply from the backend, carrying its `detail`. */
export class DemoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DemoApiError";
  }
}

/** The backend's base URL, or undefined to run the built-in local engine. The only read of this variable. */
export function apiBaseUrl(): string | undefined {
  // Spelled out in full so Next inlines it into the client bundle.
  const url = process.env.NEXT_PUBLIC_CASERELAY_API_URL?.trim();
  return url ? url : undefined;
}

export function createDemoApi(
  baseUrl: string,
  deps: { fetch?: typeof fetch; EventSource?: typeof EventSource } = {},
): DemoApi {
  const root = baseUrl.replace(/\/+$/, "");
  const doFetch = deps.fetch ?? ((input, init) => fetch(input, init));

  return {
    async send(cmd) {
      const res = await doFetch(`${root}/api/commands`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cmd),
      });
      if (!res.ok) throw await errorFrom(res);
      return (await res.json()) as DemoData;
    },

    subscribe(onData, onError) {
      const Source = deps.EventSource ?? EventSource;
      const source = new Source(`${root}/api/stream`);
      source.addEventListener("snapshot", (e) => {
        let data: DemoData;
        try {
          data = JSON.parse((e as MessageEvent<string>).data) as DemoData;
        } catch (err) {
          onError?.(err);
          return;
        }
        onData(data);
      });
      source.onerror = (e) => onError?.(e);
      return () => source.close();
    },
  };
}

async function errorFrom(res: Response): Promise<DemoApiError> {
  let detail: unknown;
  try {
    detail = ((await res.json()) as { detail?: unknown }).detail;
  } catch {
    detail = undefined;
  }
  const message =
    typeof detail === "string"
      ? detail
      : detail !== undefined
        ? JSON.stringify(detail)
        : `Request failed with status ${res.status}`;
  return new DemoApiError(message, res.status);
}
