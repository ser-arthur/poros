import { afterEach, describe, expect, it, vi } from "vitest";
import { EG556N_CASE, runCase } from "@poros/engine";
import type { RunRequest } from "@poros/engine/worker";
import { download } from "../src/lib/export";
import { listOf, pairName, quantityText, unitButtonLabel, unitLabel } from "../src/lib/labels";
import { workerRunner } from "../src/lib/runner";

class FakeWorker {
  static last: FakeWorker | null = null;
  posted: RunRequest[] = [];
  terminated = false;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault: () => void }) => void) | null = null;
  constructor(
    readonly url: URL,
    readonly options: { type: string },
  ) {
    FakeWorker.last = this;
  }
  postMessage(request: RunRequest) {
    this.posted.push(request);
  }
  terminate() {
    this.terminated = true;
  }
}

afterEach(() => vi.unstubAllGlobals());

describe("the worker runner", () => {
  it("loads the engine worker as a module and matches each answer to its request", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const runner = workerRunner();
    const worker = FakeWorker.last!;
    expect(worker.url.pathname.endsWith("/workers/engine.worker.ts")).toBe(true);
    expect(worker.options).toEqual({ type: "module" });
    const small = { ...EG556N_CASE, simulation: { runs: 1_000, seed: 3, sampling: "lhs" as const } };
    const first = runner.run(small);
    const second = runner.run(small, { columns: true });
    expect(worker.posted.map((request) => [request.id, request.columns])).toEqual([
      [1, false],
      [2, true],
    ]);
    const outcome = runCase(small);
    worker.onmessage!({ data: { id: 2, result: { ...outcome, name: "second" } } });
    worker.onmessage!({ data: { id: 1, result: { ...outcome, name: "first" } } });
    expect(((await first) as { name: string }).name).toBe("first");
    expect(((await second) as { name: string }).name).toBe("second");
    runner.dispose();
    expect(worker.terminated).toBe(true);
  });

  it("rejects pending runs when the worker fails", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const runner = workerRunner();
    const pending = runner.run(EG556N_CASE);
    let prevented = false;
    FakeWorker.last!.onerror!({ message: "", preventDefault: () => (prevented = true) });
    await expect(pending).rejects.toThrow("The engine stopped unexpectedly.");
    expect(prevented).toBe(true);
  });
});

describe("labels", () => {
  it("names pairs and lists the way the canvas does", () => {
    expect(pairName("porosity", "sw")).toBe("Porosity and Sw");
    expect(pairName("ntg", "porosity")).toBe("NTG and porosity");
    expect(listOf(["porosity"])).toBe("Porosity");
    expect(listOf(["porosity", "sw"])).toBe("Porosity and Sw");
    expect(listOf(["porosity", "sw", "ntg"])).toBe("Porosity, Sw and NTG");
  });

  it("puts the unit beside every quantity except a bare fraction", () => {
    expect(quantityText(10.61, "km2")).toBe("10.6 km²");
    expect(quantityText(0.183, "fraction")).toBe("0.183");
    expect(quantityText(18.3, "percent")).toBe("18.3%");
    expect(quantityText(1.16, "rm3/Sm3")).toBe("1.16 rm³/Sm³");
    expect(unitLabel("unknown")).toBe("unknown");
  });

  it("names a unit button by the unit it shows first, then in full", () => {
    expect(unitButtonLabel("Area", "km2")).toBe("Area unit: km², square kilometres");
    expect(unitButtonLabel("Area", "acre")).toBe("Area unit: acres");
    expect(unitButtonLabel("Boi", "rm3/Sm3")).toMatch(/^Boi unit: rm³\/Sm³, /);
  });
});

describe("downloads", () => {
  it("saves a blob through a temporary link", () => {
    vi.useFakeTimers();
    const created: Blob[] = [];
    const revoked: string[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: (blob: Blob) => (created.push(blob), "blob:poros"), revokeObjectURL: (url: string) => revoked.push(url) }),
    );
    const clicks: string[] = [];
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicks.push(`${this.download} ${this.href}`);
    };
    download(["a,b\n", "1,2\n"], "text/csv", "runs.csv");
    HTMLAnchorElement.prototype.click = original;
    expect(clicks).toEqual(["runs.csv blob:poros"]);
    expect(created[0].type).toBe("text/csv");
    expect(created[0].size).toBe(8);
    expect(document.querySelector("a[download]")).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(revoked).toEqual(["blob:poros"]);
    vi.useRealTimers();
  });
});
