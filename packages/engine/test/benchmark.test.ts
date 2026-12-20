import { describe, expect, it } from "vitest";
import { FIXTURES, evaluateFixture, judge, runBenchmarks, type Check, type FixtureResult } from "../src/benchmark";
import { runCase, type RunResult } from "../src/run";

const results: FixtureResult[] = runBenchmarks();

describe("benchmark fixtures", () => {
  it("ships eleven fixtures with 31 checks between them", () => {
    expect(FIXTURES.map((fixture) => fixture.id)).toEqual([
      "T1-FIXED",
      "T1-LOGN",
      "T1-UNIF",
      "T1-CORR",
      "T2-ORIG",
      "T2-COURSE",
      "T2-VOLVE",
      "T4-SIEMEK",
      "T4-THANDER",
      "T4-KOSOVA",
      "T4-STATOIL93",
    ]);
    expect(FIXTURES.reduce((total, fixture) => total + fixture.checks.length, 0)).toBe(31);
  });

  it.each(FIXTURES.map((fixture, index) => [fixture.id, index] as const))("%s returns its expected verdict on every check", (_id, index) => {
    const result = results[index];
    expect(result.checks).toHaveLength(FIXTURES[index].checks.length);
    for (const check of result.checks) {
      expect({ statistic: check.statistic, verdict: check.verdict }).toEqual({
        statistic: check.statistic,
        verdict: check.expectedVerdict,
      });
    }
  });

  it("returns no FAIL anywhere and DISAGREES only on the four recorded values", () => {
    const all = results.flatMap((result) => result.checks.map((check) => [result.id, check.statistic, check.verdict]));
    expect(all).toHaveLength(31);
    expect(all.filter(([, , verdict]) => verdict === "FAIL")).toEqual([]);
    expect(all.filter(([, , verdict]) => verdict === "DISAGREES WITH PUBLICATION")).toEqual([
      ["T4-SIEMEK", "p10", "DISAGREES WITH PUBLICATION"],
      ["T4-THANDER", "p90", "DISAGREES WITH PUBLICATION"],
      ["T4-THANDER", "p10", "DISAGREES WITH PUBLICATION"],
      ["T4-STATOIL93", "p10", "DISAGREES WITH PUBLICATION"],
    ]);
    expect(results.map((result) => result.verdict)).toEqual([
      "PASS",
      "PASS",
      "PASS",
      "PASS",
      "PASS",
      "PASS",
      "PASS",
      "DISAGREES WITH PUBLICATION",
      "DISAGREES WITH PUBLICATION",
      "PASS",
      "DISAGREES WITH PUBLICATION",
    ]);
  });

  it("records evidence for every DISAGREES verdict", () => {
    for (const fixture of FIXTURES) {
      for (const check of fixture.checks) {
        if (check.expectedVerdict === "DISAGREES WITH PUBLICATION") expect(check.evidence?.length).toBeGreaterThan(40);
      }
    }
  });

  it("raises the warnings each fixture expects", () => {
    FIXTURES.forEach((fixture, index) => {
      for (const rule of fixture.expectedWarnings ?? []) expect(results[index].warnings).toContain(rule);
    });
    expect(results.find((result) => result.id === "T4-KOSOVA")!.warnings).toContain("density-range");
  });

  it("enters Statoil's 1993 rock volumes as area at a fixed 27 m", () => {
    const { area, grossThickness } = FIXTURES.find((fixture) => fixture.id === "T4-STATOIL93")!.case.inputs;
    expect(grossThickness.dist).toEqual({ type: "fixed", value: 27 });
    if (area.dist.type !== "triangular") throw new Error("expected a triangular area");
    expect(area.dist.min * 27).toBeCloseTo(36.105368, 4);
    expect(area.dist.mode * 27).toBeCloseTo(91.203736, 4);
    expect(area.dist.max * 27).toBeCloseTo(121.91976, 4);
  });
});

describe("verdict rules", () => {
  const fixture = FIXTURES.find((item) => item.id === "T4-THANDER")!;
  const run = runCase(fixture.case) as RunResult;

  it("fails a value outside both the published band and the reference", () => {
    const check: Check = { ...fixture.checks[1], reference: 18.4 };
    expect(judge(check, run).verdict).toBe("FAIL");
  });

  it("does not allow DISAGREES without recorded evidence", () => {
    const check: Check = { ...fixture.checks[1], evidence: undefined };
    expect(judge(check, run).verdict).toBe("FAIL");
  });

  it("does not allow DISAGREES on a value that is not published", () => {
    const check: Check = { ...fixture.checks[1], basis: "original" };
    expect(judge(check, run).verdict).toBe("FAIL");
  });

  it("treats a benchmark that compared nothing as a FAIL", () => {
    expect(evaluateFixture({ ...fixture, checks: [] }, run).verdict).toBe("FAIL");
    expect(evaluateFixture(fixture, null).verdict).toBe("FAIL");
  });

  it("fails a rank check whose pair was never correlated", () => {
    const check: Check = { statistic: "rank:area:boi", expected: 0, band: { kind: "absolute", tolerance: 0.01 }, basis: "exact", expectedVerdict: "PASS", reference: 0 };
    const result = judge(check, run);
    expect(Number.isNaN(result.engine)).toBe(true);
    expect(result.verdict).toBe("FAIL");
  });

  it("reports the relative difference from the expected value", () => {
    const mean = judge(fixture.checks[0], run);
    expect(mean.difference).toBeCloseTo((mean.engine - 74.35) / 74.35, 12);
  });
});
