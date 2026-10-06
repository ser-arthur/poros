import type { Case, RunFailure, RunResult } from "@poros/engine";
import type { RunRequest, RunResponse } from "@poros/engine/worker";

export type RunOutcome = RunResult | RunFailure;

export type Runner = {
  run(c: Case, options?: { columns?: boolean }): Promise<RunOutcome>;
  dispose(): void;
};

export function workerRunner(): Runner {
  const worker = new Worker(new URL("../workers/engine.worker.ts", import.meta.url), { type: "module" });
  const pending = new Map<number, { resolve: (outcome: RunOutcome) => void; reject: (error: Error) => void }>();
  let next = 1;
  worker.onmessage = (event: MessageEvent<RunResponse>) => {
    const entry = pending.get(event.data.id);
    pending.delete(event.data.id);
    entry?.resolve(event.data.result);
  };
  worker.onerror = (event) => {
    event.preventDefault();
    const error = new Error(event.message || "The engine stopped unexpectedly.");
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
  };
  return {
    run(c, options) {
      const id = next++;
      return new Promise<RunOutcome>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        const request: RunRequest = { id, case: c, columns: options?.columns === true };
        worker.postMessage(request);
      });
    },
    dispose() {
      worker.terminate();
      pending.clear();
    },
  };
}
