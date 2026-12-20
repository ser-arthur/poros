import { describe, expect, it } from "vitest";
import { COURSE_CASE } from "../src/cases";
import { LogNormal } from "../src/distributions";
import { runCase, type RunResult } from "../src/run";
import { SPIDER_STEPS, contributions, deterministic, evaluate, spider, tornado, varyingKeys } from "../src/sensitivity";
import { validateCase } from "../src/validate";
import type { Case } from "../src/types";

function run(c: Case): RunResult {
  const result = runCase(c);
  if (!result.ok) throw new Error(result.errors.map((error) => error.text).join(" "));
  return result;
}

describe("rank correlation", () => {
  it("matches (6/π)·asin(ρ/2) within 0.005 for an independent lognormal product", () => {
    const c: Case = {
      ...structuredClone(COURSE_CASE),
      correlations: [],
      inputs: {
        area: { unit: "km2", dist: { type: "lognormal", mean: 15, sd: 3.75 } },
        grossThickness: { unit: "m", dist: { type: "lognormal", mean: 25, sd: 2.75 } },
        ntg: { unit: "fraction", dist: { type: "lognormal", mean: 0.65, sd: 0.05 } },
        porosity: { unit: "fraction", dist: { type: "lognormal", mean: 0.23, sd: 0.0375 } },
        sw: { unit: "fraction", dist: { type: "fixed", value: 0.35 } },
        boi: { unit: "rm3/Sm3", dist: { type: "fixed", value: 1.1 } },
      },
    };
    const result = run(c);
    const prepared = validateCase(c).prepared!;
    const sigma = (key: "area" | "grossThickness" | "ntg" | "porosity") => (prepared.inputs[key]!.model as LogNormal).sigma;
    const keys = ["area", "grossThickness", "ntg", "porosity"] as const;
    const total = Math.sqrt(keys.reduce((sum, key) => sum + sigma(key) ** 2, 0));
    let checked = 0;
    for (const key of keys) {
      const exact = (6 / Math.PI) * Math.asin(sigma(key) / total / 2);
      const entry = result.sensitivity.contributions.find((item) => item.key === key)!;
      expect(Math.abs(entry.rank - exact)).toBeLessThan(0.005);
      checked++;
    }
    expect(checked).toBe(4);
    expect(result.sensitivity.contributions).toHaveLength(4);
  });
});

describe("the course case", () => {
  const result = run(COURSE_CASE);
  const prepared = validateCase(COURSE_CASE).prepared!;

  it("gives 202.5 MMSTB with every input at its P50", () => {
    expect(deterministic(prepared)).toBeCloseTo(202.5054797093152, 9);
    expect(result.sensitivity.deterministic).toBe(deterministic(prepared));
  });

  it("swings each input from its own P90 to its own P10, widest bar first", () => {
    const bars = result.sensitivity.tornado.map((bar) => [bar.key, +bar.outputAtLow.toFixed(1), +bar.outputAtHigh.toFixed(1)]);
    expect(bars).toEqual([
      ["area", 147.7, 277.7],
      ["porosity", 162.1, 247.1],
      ["ntg", 159.9, 240.3],
      ["sw", 240.2, 160.0],
      ["grossThickness", 175.9, 233.1],
      ["boi", 213.2, 192.8],
    ]);
    const area = result.sensitivity.tornado[0];
    expect(area.inputLow).toBeCloseTo(10.61, 9);
    expect(area.inputHigh).toBeCloseTo(19.95, 9);
    for (let i = 1; i < result.sensitivity.tornado.length; i++) {
      expect(result.sensitivity.tornado[i].width).toBeLessThanOrEqual(result.sensitivity.tornado[i - 1].width);
    }
  });

  it("splits the variance into signed shares that total 100%", () => {
    const shares = result.sensitivity.contributions;
    expect(shares.reduce((sum, entry) => sum + Math.abs(entry.share), 0)).toBeCloseTo(100, 10);
    expect(shares.map((entry) => [entry.key, Math.round(entry.share) || 0])).toEqual([
      ["porosity", 29],
      ["sw", -26],
      ["ntg", 23],
      ["area", 18],
      ["grossThickness", 4],
      ["boi", 0],
    ]);
    expect(result.sensitivity.overlapping).toBe(true);
  });

  it("steps each input through its 10th to 90th percentiles in nine steps", () => {
    const lines = spider(prepared);
    expect(lines).toHaveLength(6);
    for (const line of lines) {
      expect(line.percentiles).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90]);
      expect(line.values).toHaveLength(SPIDER_STEPS.length);
      expect(line.values[4]).toBeCloseTo(deterministic(prepared), 9);
    }
    const sw = lines.find((line) => line.key === "sw")!;
    expect(sw.values[0]).toBeGreaterThan(sw.values[8]);
  });

  it("leaves fixed inputs out of the sensitivity charts", () => {
    const c = structuredClone(COURSE_CASE);
    c.inputs.boi.dist = { type: "fixed", value: 1.1 };
    const fixed = validateCase(c).prepared!;
    expect(varyingKeys(fixed)).toEqual(["area", "grossThickness", "ntg", "porosity", "sw"]);
    expect(tornado(fixed).map((bar) => bar.key)).not.toContain("boi");
  });
});

describe("with an oil density", () => {
  const c = structuredClone(COURSE_CASE);
  c.inputs.density = { unit: "t/m3", dist: { type: "triangular", min: 0.8, mode: 0.85, max: 0.9 } };
  c.units.output = "Mt";
  const prepared = validateCase(c).prepared!;

  it("includes density in the tornado when results are a mass", () => {
    const keys = tornado(prepared).map((bar) => bar.key);
    expect(keys).toContain("density");
    expect(evaluate(prepared, "density", 0.9)).toBeGreaterThan(evaluate(prepared, "density", 0.1));
  });

  it("leaves density out when results are a volume", () => {
    const volume = validateCase({ ...c, units: { preset: "uk" } }).prepared!;
    expect(varyingKeys(volume)).not.toContain("density");
  });
});

describe("contributions", () => {
  it("gives zero shares when nothing varies with the result", () => {
    const flat = Float64Array.from([1, 1, 1]);
    const entries = contributions(["area"], new Map([["area", flat]]), Float64Array.from([0, 1, 2]));
    expect(entries).toEqual([{ key: "area", rank: 0, share: 0 }]);
  });
});
