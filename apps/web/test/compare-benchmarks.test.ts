import { describe, expect, it } from "vitest";
import { BARREL_IN_CUBIC_METRES, DEMO_CASE, FIXTURES, runCase, type Case, type RunResult } from "@poros/engine";
import { bandText, expectedVerdict, fixtureUnit, statisticLabel, totals, viewFixture } from "../src/lib/benchmarks";
import { caseReducer } from "../src/lib/case-state";
import { caseDifferences, comparable, p50Shift, sentence, signedShare, summaryLine } from "../src/lib/compare";

const small = (c: Case, runs = 5_000): Case => ({ ...c, simulation: { ...c.simulation, runs } });

function run(c: Case): RunResult {
  const outcome = runCase(c);
  if (!outcome.ok) throw new Error(outcome.errors.map((e) => e.text).join(" "));
  return outcome;
}

describe("comparing scenarios", () => {
  const demo = run(small(DEMO_CASE));

  it("converts results into the current case's unit, or refuses another dimension", () => {
    const same = comparable(demo, "MMSTB")!;
    expect(same.factor).toBe(1);
    expect(same.p50).toBe(demo.summary.p50);
    const sm3 = comparable(demo, "e6Sm3")!;
    expect(sm3.p50).toBeCloseTo(demo.summary.p50 * BARREL_IN_CUBIC_METRES, 9);
    expect(sm3.values[500]).toBeCloseTo(demo.exceedance.value[500] * BARREL_IN_CUBIC_METRES, 9);
    expect(sm3.ratio).toBe(demo.summary.ratio);
    expect(comparable(demo, "Mt")).toBeNull();
  });

  it("names what differs, judging inputs by their physical value", () => {
    const independent = { ...DEMO_CASE, correlations: [] };
    expect(caseDifferences(DEMO_CASE, independent)).toEqual(["correlations"]);
    const us = caseReducer(DEMO_CASE, { type: "preset", preset: "us" });
    expect(caseDifferences(DEMO_CASE, us)).toEqual(["unit preset"]);
    const reordered = { ...DEMO_CASE, correlations: [...DEMO_CASE.correlations].reverse().map((p) => ({ a: p.b, b: p.a, spearman: p.spearman })) };
    expect(caseDifferences(DEMO_CASE, reordered)).toEqual([]);
    const changed = caseReducer(caseReducer(DEMO_CASE, { type: "field", key: "area", field: "p10", value: 25 }), { type: "sampling", value: "mc" });
    expect(caseDifferences(DEMO_CASE, changed)).toEqual(["area", "sampling"]);
    const dense = caseReducer(DEMO_CASE, { type: "add-density" });
    expect(caseDifferences(DEMO_CASE, dense)).toEqual(["oil density"]);
  });

  it("writes lists and shifts plainly", () => {
    expect(sentence([])).toBe("");
    expect(sentence(["correlations"])).toBe("Correlations");
    expect(sentence(["area", "seed", "sampling"])).toBe("Area, seed and sampling");
    expect(signedShare(0)).toBe("0%");
    expect(signedShare(-0.0105)).toBe("−1.1%");
    expect(signedShare(0.0005)).toBe("+0.050%");
  });

  it("sums up the spread and the P50 movement", () => {
    const independent = run(small({ ...DEMO_CASE, meta: { ...DEMO_CASE.meta, name: "Independent" }, correlations: [] }));
    const a = comparable(demo, "MMSTB")!;
    const b = comparable(independent, "MMSTB")!;
    expect(summaryLine([{ name: "Demo", values: a }])).toBeNull();
    const line = summaryLine([
      { name: "Demo", values: a },
      { name: "Independent", values: b },
    ])!;
    expect(line).toMatch(/^P10\/P90 runs from \d\.\d\d for Independent to \d\.\d\d for Demo, and the P50 moves by up to \d+\.\d% from the current case\.$/);
    expect(Math.abs(p50Shift(b, a))).toBeGreaterThan(0);
  });
});

describe("benchmark views", () => {
  const fixed = FIXTURES.find((f) => f.id === "T1-FIXED")!;
  const corr = FIXTURES.find((f) => f.id === "T1-CORR")!;

  it("labels statistics, bands and units", () => {
    expect(statisticLabel("p90")).toBe("P90");
    expect(statisticLabel("mean")).toBe("Mean");
    expect(statisticLabel("rank:porosity:sw")).toBe("Porosity with Sw");
    expect(bandText({ kind: "relative", tolerance: 1e-9 })).toBe("1e−9 relative");
    expect(bandText({ kind: "relative", tolerance: 0.03 })).toBe("±3.0%");
    expect(bandText({ kind: "absolute", tolerance: 0.01 })).toBe("±0.01");
    expect(bandText({ kind: "interval" })).toBe("99.9% interval");
    expect(fixtureUnit(fixed)).toBe("MMSTB");
    expect(fixtureUnit(corr)).toBe("rank correlation");
    expect(fixtureUnit(FIXTURES.find((f) => f.id === "T4-KOSOVA")!)).toBe("Mt");
    expect(expectedVerdict(FIXTURES.find((f) => f.id === "T4-THANDER")!)).toBe("DISAGREES WITH PUBLICATION");
    expect(expectedVerdict(fixed)).toBe("PASS");
  });

  it("judges a fixture run and draws its bands", () => {
    const view = viewFixture(fixed, runCase(fixed.case));
    expect(view.matches).toBe(true);
    expect(view.checks.map((c) => c.verdict)).toEqual(["PASS", "PASS"]);
    expect(view.checks[0].low).toBeCloseTo(fixed.checks[0].expected * (1 - 1e-9), 6);
    const ranks = viewFixture(corr, runCase(corr.case));
    expect(ranks.matches).toBe(true);
    expect(ranks.checks[0].high - ranks.checks[0].low).toBeCloseTo(0.02, 12);
    const counted = totals([view, ranks]);
    expect(counted).toEqual({ fixtures: 2, matching: 2, checks: 5, pass: 5, disagree: 0, fail: 0 });
  });

  it("marks a fixture that cannot run as failing", () => {
    const view = viewFixture(fixed, {
      ok: false,
      engineVersion: "x",
      errors: [{ severity: "error", rule: "simulation", field: "", text: "Broken." }],
      warnings: [],
    });
    expect(view.matches).toBe(false);
    expect(view.verdict).toBe("FAIL");
    expect(view.error).toBe("Broken.");
  });
});
