import { describe, expect, it } from "vitest";
import { EG556N_CASE } from "../src/cases";
import { runCase } from "../src/run";
import type { Case } from "../src/types";

const at = (runs: number): Case => ({ ...EG556N_CASE, simulation: { ...EG556N_CASE.simulation, runs } });

function timed(c: Case): number {
  const started = performance.now();
  const result = runCase(c);
  const elapsed = performance.now() - started;
  expect(result.ok).toBe(true);
  return elapsed;
}

describe("performance of the full engine on the EG556N case", () => {
  it("completes 100,000 runs in under 500 ms once warm", () => {
    timed(at(100_000));
    const elapsed = Math.min(timed(at(100_000)), timed(at(100_000)));
    expect(elapsed).toBeLessThan(500);
  });

  it("completes 1,000,000 runs in under 5 s", () => {
    expect(timed(at(1_000_000))).toBeLessThan(5_000);
  });
});
