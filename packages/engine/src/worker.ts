import { runCase, transferables, type RunFailure, type RunResult } from "./run";
import type { Case } from "./types";

export type RunRequest = { id: number; case: Case; columns?: boolean };
export type RunResponse = { id: number; result: RunResult | RunFailure };

type Scope = {
  onmessage: ((event: { data: RunRequest }) => void) | null;
  postMessage(message: RunResponse, transfer: ArrayBuffer[]): void;
};

export function handle(request: RunRequest, post: Scope["postMessage"]): void {
  const result = runCase(request.case, { columns: request.columns === true });
  post({ id: request.id, result }, transferables(result));
}

export function attach(scope: Scope): void {
  scope.onmessage = (event) => handle(event.data, (message, transfer) => scope.postMessage(message, transfer));
}

attach(globalThis as unknown as Scope);
