import { act } from "@testing-library/react";
import { DemoApiError, type DemoApi, type Snapshot } from "@/data/api";
import { runCommand, type Command } from "@/data/commands";
import { useDemo } from "@/store/demo";

interface Pending {
  cmd: Command;
  resolve: (reply: Snapshot) => void;
  reject: (err: unknown) => void;
}

/**
 * A backend whose replies wait for the test: `confirm()` applies the oldest command to the store's
 * data, the way the server would, and answers with the result; `refuse(status)` fails it.
 */
export function pendingBackend() {
  const queue: Pending[] = [];
  const sent: Command[] = [];
  const api: DemoApi = {
    send: (cmd) =>
      new Promise<Snapshot>((resolve, reject) => {
        sent.push(cmd);
        queue.push({ cmd, resolve, reject });
      }),
    subscribe: () => () => {},
  };
  const next = () => {
    const p = queue.shift();
    if (!p) throw new Error("No command is waiting for the server");
    return p;
  };
  return {
    api,
    sent,
    get waiting() {
      return queue.length;
    },
    async confirm() {
      const p = next();
      const data = runCommand(useDemo.getState().data, p.cmd, Date.now());
      await act(async () => p.resolve({ data, revision: undefined }));
    },
    async refuse(status = 500, detail = "Server detail") {
      const p = next();
      await act(async () => p.reject(new DemoApiError(detail, status)));
    },
  };
}
