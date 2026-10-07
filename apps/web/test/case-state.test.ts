import { describe, expect, it } from "vitest";
import { ACRES_PER_SQUARE_KILOMETRE, EG556N_CASE, FOOT_IN_METRES, limitsIn, runCase, validateCase, type Case, type RunResult } from "@poros/engine";
import {
  caseReducer,
  choicesFor,
  convertInput,
  defaultDensity,
  fieldsOf,
  formOf,
  messagesAt,
  percentilesOf,
  seedDistribution,
  suggestPair,
  unitChoices,
  type CaseAction,
} from "../src/lib/case-state";

const apply = (c: Case, ...actions: CaseAction[]) => actions.reduce(caseReducer, c);
const small = (c: Case): Case => ({ ...c, simulation: { ...c.simulation, runs: 5_000 } });
const relative = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

function run(c: Case): RunResult {
  const result = runCase(c);
  if (!result.ok) throw new Error(result.errors.map((error) => error.text).join(" "));
  return result;
}

describe("switching the unit preset", () => {
  const us = apply(EG556N_CASE, { type: "preset", preset: "us" });

  it("converts every input into the preset's units", () => {
    expect(us.units).toEqual({ preset: "us" });
    expect(us.inputs.area.unit).toBe("acre");
    expect(us.inputs.grossThickness.unit).toBe("ft");
    expect(us.inputs.boi.unit).toBe("rb/STB");
    const area = us.inputs.area.dist as { p90: number; p50: number; p10: number };
    expect(relative(area.p90, 10.61 * ACRES_PER_SQUARE_KILOMETRE)).toBeLessThan(1e-14);
    const thickness = us.inputs.grossThickness.dist as { p10: number };
    expect(relative(thickness.p10, 28.6 / FOOT_IN_METRES)).toBeLessThan(1e-14);
    expect(us.inputs.boi.dist).toEqual(EG556N_CASE.inputs.boi.dist);
  });

  it("comes back to the same numbers after a round trip", () => {
    const back = apply(us, { type: "preset", preset: "uk" });
    const area = back.inputs.area.dist as { p90: number; p10: number };
    expect(relative(area.p90, 10.61)).toBeLessThan(1e-14);
    expect(relative(area.p10, 19.95)).toBeLessThan(1e-14);
  });

  it("leaves the physical result unchanged", () => {
    const uk = run(small(EG556N_CASE));
    const field = run(small(us));
    expect(field.unit).toBe("MMSTB");
    expect(relative(field.summary.p50, uk.summary.p50)).toBeLessThan(1e-9);
    expect(relative(field.summary.mean, uk.summary.mean)).toBeLessThan(1e-9);
  });

  it("moves the output to the new preset's volume but keeps a chosen mass unit", () => {
    const norway = apply(EG556N_CASE, { type: "output", unit: "MMbbl" }, { type: "preset", preset: "norway" });
    expect(norway.units).toEqual({ preset: "norway" });
    const mass = apply(EG556N_CASE, { type: "add-density" }, { type: "output", unit: "Mt" }, { type: "preset", preset: "canada" });
    expect(mass.units).toEqual({ preset: "canada", output: "Mt" });
    expect(mass.inputs.density!.unit).toBe("kg/m3");
  });
});

describe("switching one input's unit", () => {
  it("converts fractions to percent and the case still validates", () => {
    const c = apply(EG556N_CASE, { type: "unit", key: "porosity", unit: "percent" });
    const dist = c.inputs.porosity.dist as { type: string; p90: number; p50: number; p10: number };
    expect(c.inputs.porosity.unit).toBe("percent");
    expect(dist.type).toBe("beta");
    expect(dist.p90).toBeCloseTo(18.3, 12);
    expect(dist.p50).toBeCloseTo(22.9, 12);
    expect(dist.p10).toBeCloseTo(27.9, 12);
    expect(validateCase(c).ok).toBe(true);
  });

  it("converts bounds with the values", () => {
    const converted = convertInput({ unit: "m", bounds: { min: 10, max: 40 }, dist: { type: "uniform", min: 12, max: 30 } }, "ft");
    expect(converted.bounds!.min).toBeCloseTo(10 / FOOT_IN_METRES, 12);
    expect(converted.bounds!.max).toBeCloseTo(40 / FOOT_IN_METRES, 12);
    expect(converted.dist).toEqual({ type: "uniform", min: 12 / FOOT_IN_METRES, max: 30 / FOOT_IN_METRES });
  });

  it("offers only units of the input's dimension", () => {
    expect(unitChoices("area")).toEqual(["m2", "km2", "ha", "acre", "ft2", "mi2"]);
    expect(unitChoices("boi")).toEqual(["rm3/Sm3", "rb/STB"]);
  });
});

describe("switching distributions", () => {
  it("seeds a triangular from the lognormal's effective percentiles", () => {
    const c = apply(EG556N_CASE, { type: "distribution", key: "area", dist: "triangular" });
    const dist = c.inputs.area.dist as { type: string; min: number; mode: number; max: number };
    expect(dist.type).toBe("triangular");
    expect(dist.mode).toBe(14.55);
    expect(dist.min).toBeLessThan(10.61);
    expect(dist.max).toBeGreaterThan(19.95);
    expect(validateCase(c).ok).toBe(true);
  });

  it("seeds percentiles from a triangular Boi and keeps the case valid", () => {
    const c = apply(EG556N_CASE, { type: "distribution", key: "boi", dist: "lognormal" });
    expect(c.inputs.boi.dist).toEqual({ type: "lognormal", p90: 1.045, p50: 1.1, p10: 1.155 });
    expect(validateCase(c).ok).toBe(true);
  });

  it("holds triangular seeds inside physical limits", () => {
    const fraction = seedDistribution("triangular", "percentiles", { p90: 0.6, p50: 0.85, p10: 0.97 }, limitsIn("ntg", "fraction"));
    expect(fraction).toMatchObject({ type: "triangular", max: 1 });
    const boi = seedDistribution("uniform", "percentiles", { p90: 1.01, p50: 1.1, p10: 1.2 }, limitsIn("boi", "rm3/Sm3"));
    expect(boi).toMatchObject({ type: "uniform", min: 1 });
    const area = seedDistribution("pert", "percentiles", { p90: 2, p50: 10, p10: 12 }, limitsIn("area", "km2"));
    expect((area as { min: number }).min).toBeGreaterThan(0);
  });

  it("fixes an input at its P50", () => {
    const c = apply(EG556N_CASE, { type: "distribution", key: "grossThickness", dist: "fixed" });
    expect(c.inputs.grossThickness.dist).toEqual({ type: "fixed", value: 24.85 });
    expect(fieldsOf(c.inputs.grossThickness.dist)).toEqual(["value"]);
    expect(validateCase(c).ok).toBe(true);
  });

  it("swaps percentiles for mean and standard deviation and back", () => {
    const moments = apply(EG556N_CASE, { type: "form", key: "porosity", form: "moments" });
    expect(formOf(moments.inputs.porosity.dist)).toBe("moments");
    expect(fieldsOf(moments.inputs.porosity.dist)).toEqual(["mean", "sd"]);
    expect(validateCase(moments).ok).toBe(true);
    const back = apply(moments, { type: "form", key: "porosity", form: "percentiles" });
    expect(fieldsOf(back.inputs.porosity.dist)).toEqual(["p90", "p50", "p10"]);
    expect(formOf(EG556N_CASE.inputs.boi.dist)).toBeNull();
  });

  it("offers beta only where the range has two ends", () => {
    expect(choicesFor("porosity", EG556N_CASE.inputs.porosity).find((c) => c.type === "beta")!.available).toBe(true);
    expect(choicesFor("area", EG556N_CASE.inputs.area).find((c) => c.type === "beta")!.available).toBe(false);
  });

  it("reads percentiles from whatever has been entered when the fit fails", () => {
    expect(percentilesOf("area", { unit: "km2", dist: { type: "lognormal", p90: -1, p50: 2, p10: 5 } })).toEqual({ p90: -1, p50: 2, p10: 5 });
    expect(percentilesOf("area", { unit: "km2", dist: { type: "lognormal", p90: NaN, p10: 5 } })).toBeNull();
  });
});

describe("editing values", () => {
  it("flags an emptied field with the exact message", () => {
    const c = apply(EG556N_CASE, { type: "field", key: "area", field: "p10", value: NaN });
    const errors = messagesAt(validateCase(c).errors, "inputs.area");
    expect(errors.map((error) => error.text)).toEqual(["Area: enter a number for P10 (high)."]);
  });

  it("sets runs, seed, sampling and the name", () => {
    const c = apply(
      EG556N_CASE,
      { type: "runs", value: 20_000 },
      { type: "seed", value: 7 },
      { type: "sampling", value: "mc" },
      { type: "rename", name: "Field B" },
    );
    expect(c.simulation).toEqual({ runs: 20_000, seed: 7, sampling: "mc" });
    expect(c.meta.name).toBe("Field B");
  });

  it("replaces the whole case on load", () => {
    const other = { ...EG556N_CASE, meta: { ...EG556N_CASE.meta, name: "Loaded" } };
    expect(caseReducer(EG556N_CASE, { type: "load", value: other })).toBe(other);
  });
});

describe("oil density", () => {
  it("adds a density in the preset's unit, near 35 °API", () => {
    expect(defaultDensity("uk")).toEqual({ unit: "kg/m3", dist: { type: "normal", p90: 830, p50: 850, p10: 870 } });
    expect(defaultDensity("us")).toEqual({ unit: "sg", dist: { type: "normal", p90: 0.831, p50: 0.851, p10: 0.871 } });
    const c = apply(EG556N_CASE, { type: "add-density" }, { type: "output", unit: "Mt" });
    expect(validateCase(c).ok).toBe(true);
  });

  it("removes the density with every correlation that used it", () => {
    const c = apply(EG556N_CASE, { type: "add-density" }, { type: "add-correlation", pair: { a: "density", b: "boi", spearman: -0.4 } });
    expect(c.correlations).toHaveLength(4);
    const removed = apply(c, { type: "remove-density" });
    expect(removed.inputs.density).toBeUndefined();
    expect(removed.correlations).toEqual(EG556N_CASE.correlations);
    expect(apply(EG556N_CASE, { type: "remove-density" })).toBe(EG556N_CASE);
  });

  it("asks for a density when mass is chosen without one", () => {
    const c = apply(EG556N_CASE, { type: "output", unit: "Mt" });
    expect(validateCase(c).errors.map((error) => error.text)).toContain("Results in Mt need an oil density. Add a density or choose a volume unit.");
  });
});

describe("correlations", () => {
  it("adds, edits and removes pairs", () => {
    let c = apply(EG556N_CASE, { type: "add-correlation", pair: { a: "area", b: "grossThickness", spearman: 0.2 } });
    c = apply(c, { type: "set-correlation", index: 3, pair: { spearman: 0.3 } });
    expect(c.correlations[3]).toEqual({ a: "area", b: "grossThickness", spearman: 0.3 });
    c = apply(c, { type: "remove-correlation", index: 0 });
    expect(c.correlations).toHaveLength(3);
    expect(c.correlations[0]).toEqual(EG556N_CASE.correlations[1]);
  });

  it("suggests a pair that is not yet used", () => {
    expect(suggestPair(EG556N_CASE)).toEqual({ a: "area", b: "grossThickness", spearman: 0 });
    expect(suggestPair({ ...EG556N_CASE, correlations: [] })).toEqual({ a: "porosity", b: "sw", spearman: 0 });
    const withDensity = apply(EG556N_CASE, { type: "add-density" });
    expect(suggestPair(withDensity)).toEqual({ a: "density", b: "boi", spearman: 0 });
  });
});
