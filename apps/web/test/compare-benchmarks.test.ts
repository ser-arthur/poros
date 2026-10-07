import { describe, expect, it } from "vitest";
import { BARREL_IN_CUBIC_METRES, EG556N_CASE, FIXTURES, formatNumber, runCase, type Case, type RunResult } from "@poros/engine";
import {
  CODE_ONLY_FIXTURES,
  NOTES,
  PAGE_FIXTURES,
  PAGE_GROUPS,
  SOURCES,
  SUMMARIES,
  TITLES,
  allowedText,
  bandText,
  differenceText,
  expectedLabel,
  expectedVerdict,
  fixtureUnit,
  outcomeText,
  statisticLabel,
  totals,
  viewFixture,
  warningSentence,
} from "../src/lib/benchmarks";
import { caseReducer } from "../src/lib/case-state";
import { caseDifferences, comparable, labelDuplicates, p50Shift, sentence, signedShare, summaryLine } from "../src/lib/compare";

const small = (c: Case, runs = 5_000): Case => ({ ...c, simulation: { ...c.simulation, runs } });

function run(c: Case): RunResult {
  const outcome = runCase(c);
  if (!outcome.ok) throw new Error(outcome.errors.map((e) => e.text).join(" "));
  return outcome;
}

describe("comparing scenarios", () => {
  const demo = run(small(EG556N_CASE));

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
    const independent = { ...EG556N_CASE, correlations: [] };
    expect(caseDifferences(EG556N_CASE, independent)).toEqual(["correlations"]);
    const us = caseReducer(EG556N_CASE, { type: "preset", preset: "us" });
    expect(caseDifferences(EG556N_CASE, us)).toEqual(["unit preset"]);
    const reordered = { ...EG556N_CASE, correlations: [...EG556N_CASE.correlations].reverse().map((p) => ({ a: p.b, b: p.a, spearman: p.spearman })) };
    expect(caseDifferences(EG556N_CASE, reordered)).toEqual([]);
    const changed = caseReducer(caseReducer(EG556N_CASE, { type: "field", key: "area", field: "p10", value: 25 }), { type: "sampling", value: "mc" });
    expect(caseDifferences(EG556N_CASE, changed)).toEqual(["area", "sampling"]);
    const dense = caseReducer(EG556N_CASE, { type: "add-density" });
    expect(caseDifferences(EG556N_CASE, dense)).toEqual(["oil density"]);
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
    const independent = run(small({ ...EG556N_CASE, meta: { ...EG556N_CASE.meta, name: "Independent" }, correlations: [] }));
    const a = comparable(demo, "MMSTB")!;
    const b = comparable(independent, "MMSTB")!;
    expect(summaryLine([{ name: "Demo", values: a }])).toBeNull();
    const line = summaryLine([
      { name: "Demo", values: a },
      { name: "Independent", values: b },
    ])!;
    expect(line).toMatch(/^P10\/P90 runs from \d\.\d\d for Independent to \d\.\d\d for Demo, and the P50 moves by up to \d+\.\d% from the current case\.$/);
    expect(Math.abs(p50Shift(b, a))).toBeGreaterThan(0);
    const same = summaryLine([
      { name: "Demo", values: a },
      { name: "Demo again", values: { ...a, ratio: a.ratio + 1e-6 } },
    ])!;
    expect(same).toBe(`P10/P90 is ${formatNumber(a.ratio)} for every scenario, and the P50 moves by up to 0% from the current case.`);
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

  it("shows nine tests under three questions and keeps two in the code only", () => {
    expect(PAGE_GROUPS.map((group) => group.question)).toEqual([
      "Does it reproduce real estimates?",
      "Does an independent check agree?",
      "Is the maths exact?",
    ]);
    expect(PAGE_FIXTURES.map((fixture) => fixture.id)).toEqual([
      "T4-STATOIL93",
      "T4-KOSOVA",
      "T4-SIEMEK",
      "T4-THANDER",
      "T2-VOLVE",
      "T1-FIXED",
      "T1-LOGN",
      "T1-UNIF",
      "T1-CORR",
    ]);
    expect(CODE_ONLY_FIXTURES.map((fixture) => fixture.id)).toEqual(["T2-ORIG", "T2-EG556N"]);
    expect(PAGE_FIXTURES.length + CODE_ONLY_FIXTURES.length).toBe(FIXTURES.length);
    for (const fixture of FIXTURES) {
      expect(TITLES[fixture.id], fixture.id).toBeTruthy();
      expect(SUMMARIES[fixture.id], fixture.id).toBeTruthy();
      expect(SOURCES[fixture.id], fixture.id).toBeTruthy();
      expect(NOTES[fixture.id], fixture.id).toBeTruthy();
    }
    const text = [...Object.values(TITLES), ...Object.values(SUMMARIES), ...Object.values(NOTES).flat()].join(" ");
    expect(text).not.toContain(String.fromCharCode(0x2014));
    expect(text).not.toContain("NumPy reference");
  });

  it("words each check for a first-time reader", () => {
    const statoil = FIXTURES.find((f) => f.id === "T4-STATOIL93")!;
    expect(expectedLabel(statoil)).toBe("Published");
    expect(expectedLabel(FIXTURES.find((f) => f.id === "T2-VOLVE")!)).toBe("Python");
    expect(expectedLabel(fixed)).toBe("Exact");
    expect(expectedLabel(corr)).toBe("Target");
    expect(allowedText({ kind: "relative", tolerance: 1e-9 })).toBe("1 in a billion");
    expect(allowedText({ kind: "interval" })).toBe("sampling spread");
    expect(allowedText({ kind: "relative", tolerance: 0.03 })).toBe("±3.0%");
    expect(differenceText({ statistic: "p10", engine: 13.3, expected: 12.83, difference: (13.3 - 12.83) / 12.83 })).toBe("+3.7%");
    expect(differenceText({ statistic: "p90", engine: 7.08, expected: 7.22, difference: (7.08 - 7.22) / 7.22 })).toBe("−1.9%");
    expect(differenceText({ statistic: "mean", engine: 1, expected: 1, difference: 1e-12 })).toBe("0.0%");
    expect(differenceText({ statistic: "p50", engine: 1, expected: 1, difference: 0.0003 })).toBe("+0.030%");
    expect(differenceText({ statistic: "rank:porosity:sw", engine: -0.4987, expected: -0.5, difference: 0 })).toBe("+0.001");
    const view = viewFixture(statoil, runCase(statoil.case));
    expect(view.matches).toBe(true);
    expect(outcomeText(view)).toBe("1 of 3 disagrees");
    expect(outcomeText(viewFixture(fixed, runCase(fixed.case)))).toBe("All 2 pass");
    expect(warningSentence("density-range", true)).toBe("Poros also warns that some of the paper's oil densities are implausible, as it should.");
    expect(warningSentence("density-range", false)).toBe("Density warning did not fire, though it should.");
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
    expect(outcomeText(view)).toBe("Did not run");
  });
});

describe("scenario names", () => {
  it("labels a saved scenario by when it was saved when another shares its name", () => {
    const named = labelDuplicates([
      { name: "EG556N demo field", current: true },
      { name: "EG556N demo field", current: false, savedAt: "2026-10-06T16:40:00.000Z" },
      { name: "EG556N demo field", current: false, savedAt: "2026-10-06T16:40:00.000Z" },
      { name: "Seed nine", current: false, savedAt: "2026-10-06T16:41:00.000Z" },
    ]).map((entry) => entry.name);
    expect(named[0]).toBe("EG556N demo field");
    expect(named[1]).toMatch(/^EG556N demo field \(saved \d{1,2} Oct, \d{2}:\d{2}\)$/);
    expect(named[2]).toMatch(/^EG556N demo field \(saved \d{1,2} Oct, \d{2}:\d{2}, 2\)$/);
    expect(named[3]).toBe("Seed nine");
    expect(new Set(named).size).toBe(4);
  });

  it("leaves names alone when they are already distinct", () => {
    const entries = [
      { name: "Base", current: true },
      { name: "Upside", current: false, savedAt: "not a date" },
    ];
    expect(labelDuplicates(entries)).toEqual(entries);
    expect(
      labelDuplicates([
        { name: "A", current: true },
        { name: "A", current: false, savedAt: "bad" },
      ])[1].name,
    ).toBe("A (saved)");
  });
});
