import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import recorded from "./fixtures/eg556n-summary.json";
import volve from "./fixtures/volve-summary.json";
import { FIXTURES } from "../src/benchmark";
import { DEMO_CASE, EG556N_CASE, VOLVE_CASE } from "../src/cases";
import { DISPLAY_SAMPLE, notSettledWarning, runCase, transferables, type RunResult } from "../src/run";
import { convert } from "../src/units";
import { ENGINE_VERSION } from "../src/version";
import type { Case, Distribution, InputUnit } from "../src/types";

function run(c: Case): RunResult {
  const result = runCase(c);
  if (!result.ok) throw new Error(result.errors.map((error) => error.text).join(" "));
  return result;
}

const relative = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

function convertDist(dist: Distribution, from: InputUnit, to: InputUnit): Distribution {
  const out = { ...dist } as Record<string, unknown>;
  for (const field of ["value", "p90", "p50", "p10", "mean", "sd", "min", "mode", "max"]) {
    if (typeof out[field] === "number") out[field] = convert(out[field] as number, from, to);
  }
  return out as Distribution;
}

describe("running a case", () => {
  const result = run(EG556N_CASE);

  it("stamps the result with the engine version from package.json", () => {
    expect(ENGINE_VERSION).toBe(packageJson.version);
    expect(result.engineVersion).toBe(ENGINE_VERSION);
  });

  it("reports in the preset's unit and states its standard conditions", () => {
    expect(result.unit).toBe("MMSTB");
    expect(result.standardConditions).toBe("60 °F and 14.696 psia");
    expect(result.name).toBe("EG556N demo field");
    expect(result.runs).toBe(200_000);
    expect(result.values).toHaveLength(200_000);
  });

  it("reproduces the recorded EG556N results bit for bit", () => {
    expect(recorded.engineVersion).toBe(ENGINE_VERSION);
    expect(result.summary.p90).toBe(recorded.p90);
    expect(result.summary.p50).toBe(recorded.p50);
    expect(result.summary.p10).toBe(recorded.p10);
    expect(result.summary.mean).toBe(recorded.mean);
    expect(result.summary.sd).toBe(recorded.sd);
    expect(result.sensitivity.deterministic).toBe(recorded.deterministic);
  });

  it("agrees with the NumPy reference for the EG556N case within 1%", () => {
    expect(relative(result.summary.p90, 105.02753318852263)).toBeLessThan(0.01);
    expect(relative(result.summary.p50, 196.94868494499752)).toBeLessThan(0.01);
    expect(relative(result.summary.p10, 347.5023668916973)).toBeLessThan(0.01);
    expect(result.settled.settled).toBe(true);
    expect(result.settled.widest).toBeLessThan(0.01);
  });

  it("returns every curve the charts need", () => {
    expect(result.exceedance.value).toHaveLength(1001);
    expect(result.histogram.counts.length).toBeLessThanOrEqual(60);
    expect(result.convergence).toHaveLength(20);
    expect(result.convergence[19].runs).toBe(200_000);
    expect(result.logProbability).toHaveLength(15);
    expect(result.lognormal.excluded).toBe(0);
  });

  it("keeps a 5,000-run display sample of the result and of every input in its entered unit", () => {
    expect(result.display).toHaveLength(DISPLAY_SAMPLE);
    expect(Array.from(result.display)).toEqual(Array.from(result.values.subarray(0, DISPLAY_SAMPLE)));
    const area = result.inputs.area!;
    expect(area.display).toHaveLength(DISPLAY_SAMPLE);
    expect(area.unit).toBe("km2");
    expect(Math.min(...area.display)).toBeGreaterThan(0);
    expect(Math.max(...area.display)).toBeLessThan(100);
    expect(area.effective.p90).toBeCloseTo(10.61, 9);
  });

  it("reports the rank correlations achieved for every target", () => {
    expect(result.correlations.map((pair) => [pair.a, pair.b, pair.target])).toEqual([
      ["porosity", "sw", -0.5],
      ["ntg", "porosity", 0.4],
      ["ntg", "sw", -0.3],
    ]);
    for (const pair of result.correlations) expect(Math.abs(pair.achieved - pair.target)).toBeLessThan(0.01);
  });

  it("lists the typed arrays that can be transferred from the worker", () => {
    const buffers = transferables(result);
    expect(buffers).toContain(result.values.buffer);
    expect(buffers).toContain(result.inputs.area!.display.buffer);
    expect(new Set(buffers).size).toBe(buffers.length);
  });
});

describe("the opening case, Volve", () => {
  const result = run(VOLVE_CASE);

  it("is the case the app opens on", () => {
    expect(DEMO_CASE).toBe(VOLVE_CASE);
  });

  it("reports million Sm³ at Norwegian standard conditions, settled and with no warnings", () => {
    expect(result.name).toBe("Volve, Hugin Formation");
    expect(result.unit).toBe("e6Sm3");
    expect(result.standardConditions).toBe("15 °C and 101.325 kPa");
    expect(result.warnings).toEqual([]);
    expect(result.settled.settled).toBe(true);
  });

  it("reproduces the recorded Volve results bit for bit", () => {
    expect(volve.engineVersion).toBe(ENGINE_VERSION);
    expect(result.summary.p90).toBe(volve.p90);
    expect(result.summary.p50).toBe(volve.p50);
    expect(result.summary.p10).toBe(volve.p10);
    expect(result.summary.mean).toBe(volve.mean);
    expect(result.summary.sd).toBe(volve.sd);
    expect(result.sensitivity.deterministic).toBe(volve.deterministic);
  });

  it("is the same case as its NumPy reference fixture and agrees with it within 1%", () => {
    const fixture = FIXTURES.find((f) => f.id === "T2-VOLVE")!;
    expect({ ...fixture.case, meta: VOLVE_CASE.meta }).toEqual(VOLVE_CASE);
    for (const check of fixture.checks) {
      const statistic = check.statistic as "p90" | "p50" | "p10";
      expect(relative(result.summary[statistic], check.expected), statistic).toBeLessThan(0.01);
    }
  });

  it("reaches its porosity and water saturation rank target", () => {
    expect(result.correlations).toHaveLength(1);
    expect(Math.abs(result.correlations[0].achieved - -0.38)).toBeLessThan(0.01);
  });
});

describe("reproducibility", () => {
  const small: Case = { ...structuredClone(EG556N_CASE), simulation: { runs: 20_000, seed: 11, sampling: "lhs" } };

  it("gives bit-identical results for the same case and engine version", () => {
    expect(run(small).values).toEqual(run(small).values);
  });

  it("changes with the seed", () => {
    const other = { ...small, simulation: { ...small.simulation, seed: 12 } };
    expect(run(other).values).not.toEqual(run(small).values);
  });

  it.each(["lhs", "mc"] as const)("leaves every volume result bit-identical when an uncorrelated density is added (%s)", (sampling) => {
    const base: Case = { ...structuredClone(EG556N_CASE), simulation: { runs: 20_000, seed: 3, sampling } };
    const withDensity: Case = structuredClone(base);
    withDensity.inputs.density = { unit: "t/m3", dist: { type: "triangular", min: 0.8, mode: 0.85, max: 0.9 } };
    const a = run(base).values;
    const b = run(withDensity).values;
    expect(b).toEqual(a);
    let identical = 0;
    for (let i = 0; i < a.length; i++) if (Object.is(a[i], b[i])) identical++;
    expect(identical).toBe(20_000);
  });

  it("gives identical results for the same case in field and SI units", () => {
    const si: Case = { ...structuredClone(EG556N_CASE), simulation: { runs: 50_000, seed: 5, sampling: "lhs" } };
    const field: Case = structuredClone(si);
    field.units.preset = "us";
    field.inputs.area = { unit: "acre", dist: convertDist(si.inputs.area.dist, "km2", "acre") };
    field.inputs.grossThickness = { unit: "ft", dist: convertDist(si.inputs.grossThickness.dist, "m", "ft") };
    field.inputs.boi = { unit: "rb/STB", dist: si.inputs.boi.dist };
    const a = run(si);
    const b = run(field);
    expect(b.unit).toBe("MMSTB");
    for (const key of ["p90", "p50", "p10", "mean", "sd"] as const) {
      expect(relative(b.summary[key], a.summary[key])).toBeLessThan(1e-12);
    }
    let worst = 0;
    for (let i = 0; i < a.values.length; i++) worst = Math.max(worst, relative(b.values[i], a.values[i]));
    expect(worst).toBeLessThan(1e-12);
  });

  it("gives identical results with fractions entered in percent", () => {
    const base: Case = { ...structuredClone(EG556N_CASE), simulation: { runs: 20_000, seed: 5, sampling: "mc" } };
    const percent: Case = structuredClone(base);
    for (const key of ["ntg", "porosity", "sw"] as const) {
      percent.inputs[key] = { unit: "percent", dist: convertDist(base.inputs[key].dist, "fraction", "percent") };
    }
    const a = run(base);
    const b = run(percent);
    expect(relative(b.summary.p50, a.summary.p50)).toBeLessThan(1e-12);
  });
});

describe("failures and warnings", () => {
  it("returns the blocking errors instead of results", () => {
    const c = structuredClone(EG556N_CASE);
    c.units.output = "Mt";
    const result = runCase(c);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.engineVersion).toBe(ENGINE_VERSION);
    expect(result.errors.map((error) => error.rule)).toEqual(["mass-without-density"]);
    expect(transferables(result)).toEqual([]);
  });

  it("carries the validation warnings into the result", () => {
    const c = structuredClone(EG556N_CASE);
    c.correlations[0].spearman = 0.3;
    c.simulation.runs = 20_000;
    const result = run(c);
    expect(result.warnings.map((warning) => warning.rule)).toContain("positive-porosity-sw");
  });

  it("adds no settling warning to a settled run", () => {
    expect(notSettledWarning({ settled: true, widest: 0.005, suggestedRuns: null })).toBeNull();
  });

  it("reports mass in tonnes when a density is given", () => {
    const c = structuredClone(EG556N_CASE);
    c.inputs.density = { unit: "kg/m3", dist: { type: "fixed", value: 850 } };
    c.units.output = "Mt";
    c.simulation.runs = 20_000;
    const result = run(c);
    const volume = run({ ...c, units: { preset: "uk", output: "e6Sm3" } });
    expect(result.unit).toBe("Mt");
    expect(result.summary.p50).toBeCloseTo((volume.summary.p50 * 850) / 1000, 9);
  });
});

describe("full input columns for export", () => {
  const small: Case = { ...EG556N_CASE, simulation: { runs: 20_000, seed: 3, sampling: "lhs" } };
  const plain = run(small);
  const withColumns = runCase(small, { columns: true });

  it("leaves them out unless asked", () => {
    expect(plain.columns).toBeUndefined();
  });

  it("returns every sampled input for every run in its entered unit without changing the results", () => {
    if (!withColumns.ok) throw new Error("run failed");
    const columns = withColumns.columns!;
    expect(Object.keys(columns).sort()).toEqual(["area", "boi", "grossThickness", "ntg", "porosity", "sw"]);
    for (const column of Object.values(columns)) expect(column).toHaveLength(20_000);
    expect(Array.from(withColumns.values)).toEqual(Array.from(plain.values));
    for (const key of ["area", "porosity", "boi"] as const) {
      expect(Array.from(columns[key]!.subarray(0, DISPLAY_SAMPLE))).toEqual(Array.from(plain.inputs[key]!.display));
    }
  });

  it("hands the columns to the worker transfer list", () => {
    if (!withColumns.ok) throw new Error("run failed");
    const buffers = transferables(withColumns);
    for (const column of Object.values(withColumns.columns!)) expect(buffers).toContain(column.buffer);
  });

  it("rebuilds STOIIP from the exported columns", () => {
    if (!withColumns.ok) throw new Error("run failed");
    const { area, grossThickness, ntg, porosity, sw, boi } = withColumns.columns as Record<"area" | "grossThickness" | "ntg" | "porosity" | "sw" | "boi", Float64Array>;
    const perMMSTB = 1e6 * 0.158987294928;
    for (const i of [0, 1, 7_777, 19_999]) {
      const rebuilt = (area[i] * 1e6 * grossThickness[i] * ntg[i] * porosity[i] * (1 - sw[i])) / boi[i] / perMMSTB;
      expect(relative(rebuilt, withColumns.values[i])).toBeLessThan(1e-12);
    }
  });
});
