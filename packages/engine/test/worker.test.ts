import { describe, expect, it } from "vitest";
import { COURSE_CASE } from "../src/cases";
import type { RunResponse } from "../src/worker";
import { ENGINE_VERSION } from "../src/version";

describe("worker entry", () => {
  it("answers each request with its id, the stamped result and the buffers to transfer", async () => {
    const scope = globalThis as unknown as { onmessage: ((event: { data: unknown }) => void) | null; postMessage: unknown };
    const posted: [RunResponse, ArrayBuffer[]][] = [];
    scope.postMessage = (message: RunResponse, transfer: ArrayBuffer[]) => posted.push([message, transfer]);
    await import("../src/worker");
    expect(typeof scope.onmessage).toBe("function");
    scope.onmessage!({ data: { id: 7, case: { ...COURSE_CASE, simulation: { runs: 5_000, seed: 3, sampling: "lhs" } } } });
    expect(posted).toHaveLength(1);
    const [message, transfer] = posted[0];
    expect(message.id).toBe(7);
    expect(message.result.engineVersion).toBe(ENGINE_VERSION);
    expect(message.result.ok).toBe(true);
    if (message.result.ok) expect(transfer).toContain(message.result.values.buffer);
  });

  it("returns the errors for an invalid case", async () => {
    const { handle } = await import("../src/worker");
    const posted: RunResponse[] = [];
    handle({ id: 8, case: { ...COURSE_CASE, simulation: { runs: 10, seed: 3, sampling: "lhs" } } }, (message) => posted.push(message));
    expect(posted[0].id).toBe(8);
    expect(posted[0].result.ok).toBe(false);
  });

  it("returns every input column when the request asks for them", async () => {
    const { handle } = await import("../src/worker");
    const posted: [RunResponse, ArrayBuffer[]][] = [];
    handle({ id: 9, case: { ...COURSE_CASE, simulation: { runs: 2_000, seed: 3, sampling: "mc" } }, columns: true }, (message, transfer) => posted.push([message, transfer]));
    const [message, transfer] = posted[0];
    if (!message.result.ok) throw new Error("run failed");
    expect(message.result.columns!.area).toHaveLength(2_000);
    expect(transfer).toContain(message.result.columns!.area!.buffer);
  });
});
