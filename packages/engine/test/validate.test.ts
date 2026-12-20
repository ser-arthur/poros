import { describe, expect, it } from "vitest";
import { COURSE_CASE } from "../src/cases";
import { formatCount, formatPercent } from "../src/units";
import { validateCase } from "../src/validate";
import type { Case, Message } from "../src/types";

const demo = (): Case => structuredClone(COURSE_CASE);
const loose = (value: unknown) => value as never;

function messages(c: Case): [string, string, string][] {
  const result = validateCase(c);
  return [...result.errors, ...result.warnings].map((message: Message) => [message.rule, message.field, message.text]);
}

describe("the course case", () => {
  it("passes with no errors or warnings and prepares every input", () => {
    const result = validateCase(demo());
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(Object.keys(result.prepared!.inputs)).toEqual(["area", "grossThickness", "ntg", "porosity", "sw", "boi"]);
    expect(result.prepared!.output).toBe("MMSTB");
  });
});

describe("blocking rules", () => {
  it("1. a missing or non-numeric value", () => {
    const c = demo();
    c.inputs.area.dist = loose({ type: "lognormal", p90: 10.61, p10: null });
    c.inputs.porosity.bounds = loose({ max: "x" });
    c.correlations[0].spearman = loose(null);
    expect(messages(c)).toEqual([
      ["missing-value", "inputs.area.dist.p10", "Area: enter a number for P10 (high)."],
      ["missing-value", "inputs.porosity.bounds.max", "Porosity: enter a number for the upper bound, or remove it."],
      ["missing-value", "correlations.0", "Porosity and water saturation: enter a number for the correlation."],
    ]);
    expect(validateCase(c).prepared).toBeNull();
  });

  it("2. broken order", () => {
    const cases: [(c: Case) => void, string, string][] = [
      [(c) => (c.inputs.area.dist = { type: "lognormal", p90: 10.61, p10: 9 }), "inputs.area.dist.p90", "Area: P90 (low) must be below P10 (high)."],
      [(c) => (c.inputs.area.dist = { type: "lognormal", p90: 10.61, p50: 25, p10: 19.95 }), "inputs.area.dist.p50", "Area: P50 must lie between P90 (low) and P10 (high)."],
      [(c) => (c.inputs.boi.dist = { type: "triangular", min: 1.2, mode: 1.1, max: 1.1 }), "inputs.boi.dist.min", "Boi: Minimum must be below Maximum."],
      [(c) => (c.inputs.boi.dist = { type: "triangular", min: 1.0, mode: 1.3, max: 1.2 }), "inputs.boi.dist.mode", "Boi: Most likely must lie between Minimum and Maximum."],
      [(c) => (c.inputs.boi.dist = { type: "uniform", min: 1.3, max: 1.2 }), "inputs.boi.dist.min", "Boi: Minimum must be below Maximum."],
    ];
    for (const [edit, field, text] of cases) {
      const c = demo();
      edit(c);
      expect(messages(c)).toEqual([["order", field, text]]);
    }
  });

  it("3. a value outside physical limits", () => {
    const cases: [(c: Case) => void, string, string][] = [
      [(c) => ((c.inputs.porosity.dist as { p10: number }).p10 = 1.2), "inputs.porosity.dist.p10", "Porosity: P10 (high) must lie between 0 and 1 (entered 1.20)."],
      [
        (c) => {
          c.inputs.porosity.unit = "percent";
          c.inputs.porosity.dist = { type: "beta", p90: 18.3, p10: 127.9 };
        },
        "inputs.porosity.dist.p10",
        "Porosity: P10 (high) must lie between 0 and 100% (entered 127.9%).",
      ],
      [
        (c) => (c.inputs.boi.dist = { type: "triangular", min: 0.95, mode: 1.1, max: 1.2 }),
        "inputs.boi.dist.min",
        "Boi: Minimum must be 1.00 or above (entered 0.950 rm³/Sm³). Oil cannot expand on its way to surface.",
      ],
      [(c) => (c.inputs.area.dist = { type: "lognormal", p90: -1, p10: 19.95 }), "inputs.area.dist.p90", "Area: P90 (low) must be above 0 (entered −1.00 km²)."],
      [(c) => (c.inputs.area.dist = { type: "lognormal", mean: 15, sd: 0 }), "inputs.area.dist.sd", "Area: Standard deviation must be above 0 (entered 0.00 km²)."],
      [
        (c) => (c.inputs.density = { unit: "kg/m3", dist: { type: "fixed", value: 0 } }),
        "inputs.density.dist.value",
        "Oil density: Value must be above 0 (entered 0.00 kg/m³).",
      ],
    ];
    for (const [edit, field, text] of cases) {
      const c = demo();
      edit(c);
      expect(messages(c)).toEqual([["physical-limit", field, text]]);
    }
  });

  it("4. bounds that loosen a limit or leave no room", () => {
    const cases: [(c: Case) => void, string, string][] = [
      [
        (c) => (c.inputs.porosity.bounds = { max: 1.2 }),
        "inputs.porosity.bounds.max",
        "Porosity: the upper bound must not be above the physical limit of 1.00 (entered 1.20). Bounds can only tighten the limits.",
      ],
      [
        (c) => (c.inputs.boi.bounds = { min: 0.9 }),
        "inputs.boi.bounds.min",
        "Boi: the lower bound must not be below the physical limit of 1.00 rm³/Sm³ (entered 0.900 rm³/Sm³). Bounds can only tighten the limits.",
      ],
      [
        (c) => (c.inputs.porosity.bounds = { min: 0.3, max: 0.2 }),
        "inputs.porosity.bounds",
        "Porosity: the lower bound must be below the upper bound (entered 0.300 and 0.200).",
      ],
      [
        (c) => (c.inputs.porosity.bounds = { min: 0.9, max: 0.95 }),
        "inputs.porosity.bounds",
        "Porosity: no part of the distribution lies within the bounds. Widen the bounds or move the distribution.",
      ],
      [
        (c) => {
          c.inputs.ntg.dist = { type: "fixed", value: 0.65 };
          c.inputs.ntg.bounds = { max: 0.6 };
          c.correlations = [{ a: "porosity", b: "sw", spearman: -0.5 }];
        },
        "inputs.ntg.dist.value",
        "Net-to-gross: Value must lie within the bounds (entered 0.650).",
      ],
    ];
    for (const [edit, field, text] of cases) {
      const c = demo();
      edit(c);
      expect(messages(c)).toEqual([["bounds", field, text]]);
    }
  });

  it("5. a fit that cannot reproduce the entered values", () => {
    const cases: [(c: Case) => void, string, string][] = [
      [
        (c) => (c.inputs.ntg.dist = { type: "beta", p90: 1e-12, p10: 0.999999999999 }),
        "inputs.ntg.dist",
        "Net-to-gross: no beta distribution reproduces P90 (low) 0.00000000000100 and P10 (high) 1.00. Narrow the range or choose another distribution.",
      ],
      [
        (c) => (c.inputs.area.dist = { type: "beta", p90: 10, p10: 20 }),
        "inputs.area.dist",
        "Area: a beta distribution needs a fixed range, such as 0 to 1. Choose lognormal, triangular or PERT.",
      ],
      [
        (c) => (c.inputs.porosity.dist = { type: "beta", mean: 0.23, sd: 0.5 }),
        "inputs.porosity.dist",
        "Porosity: a beta distribution with mean 0.230 cannot have a standard deviation of 0.500. Enter a smaller standard deviation.",
      ],
      [
        (c) => (c.inputs.ntg.dist = { type: "lognormal", p90: 0, p10: 0.5 }),
        "inputs.ntg.dist",
        "Net-to-gross: a lognormal distribution needs values above 0. Raise the entries or choose another distribution.",
      ],
      [
        (c) => (c.inputs.ntg.dist = { type: "beta", p90: 0, p10: 0.5 }),
        "inputs.ntg.dist",
        "Net-to-gross: a beta distribution needs P90 (low) and P10 (high) strictly inside its range.",
      ],
    ];
    for (const [edit, field, text] of cases) {
      const c = demo();
      edit(c);
      expect(messages(c)).toEqual([["fit", field, text]]);
    }
  });

  it("6. invalid correlations, named by pair", () => {
    const cases: [(c: Case) => void, string, string][] = [
      [(c) => (c.correlations[0].spearman = -1.2), "correlations.0", "Porosity and water saturation: the correlation must lie strictly between −1 and 1 (entered −1.20)."],
      [(c) => c.correlations.push({ a: "sw", b: "porosity", spearman: -0.4 }), "correlations.3", "Water saturation and porosity are correlated twice. Keep one of the two entries."],
      [(c) => c.correlations.push({ a: "area", b: "area", spearman: 0.4 }), "correlations.3", "A correlation needs two different inputs (area entered twice)."],
      [(c) => c.correlations.push({ a: "density", b: "boi", spearman: -0.4 }), "correlations.3", "Oil density is not entered, so it cannot be correlated with Boi."],
      [
        (c) => {
          c.inputs.area.dist = { type: "fixed", value: 15 };
          c.correlations.push({ a: "area", b: "grossThickness", spearman: 0.3 });
        },
        "correlations.3",
        "Area is fixed, so it cannot be correlated with gross thickness. Give it a distribution or remove the correlation.",
      ],
      [
        (c) =>
          (c.correlations = [
            { a: "ntg", b: "porosity", spearman: 0.9 },
            { a: "porosity", b: "sw", spearman: -0.9 },
            { a: "ntg", b: "sw", spearman: 0.9 },
          ]),
        "correlations.0",
        "These correlations cannot all hold together. Change net-to-gross and porosity (0.900) or one of the pairs it shares an input with.",
      ],
    ];
    for (const [edit, field, text] of cases) {
      const c = demo();
      edit(c);
      expect(messages(c)).toEqual([["correlation", field, text]]);
    }
  });

  it("7. a mass unit with no density", () => {
    const c = demo();
    c.units.output = "Mt";
    expect(messages(c)).toEqual([["mass-without-density", "units.output", "Results in Mt need an oil density. Add a density or choose a volume unit."]]);
  });

  it("8. runs or seed out of range", () => {
    const c = demo();
    c.simulation.runs = 500;
    c.simulation.seed = 3.5;
    expect(messages(c)).toEqual([
      ["simulation", "simulation.runs", "Runs must be a whole number from 1,000 to 1,000,000 (entered 500)."],
      ["simulation", "simulation.seed", "Seed must be a whole number from 0 to 4,294,967,295 (entered 3.5)."],
    ]);
    const blank = demo();
    blank.simulation.runs = loose(undefined);
    blank.simulation.seed = -1;
    expect(messages(blank)).toEqual([
      ["simulation", "simulation.runs", "Runs must be a whole number from 1,000 to 1,000,000."],
      ["simulation", "simulation.seed", "Seed must be a whole number from 0 to 4,294,967,295 (entered −1)."],
    ]);
    const edges = demo();
    edges.simulation.runs = 1_000_000;
    edges.simulation.seed = 4_294_967_295;
    expect(validateCase(edges).ok).toBe(true);
  });
});

describe("warnings", () => {
  it("1. more than 1% of a fitted distribution outside its limits, with the effective percentiles", () => {
    const c = demo();
    c.inputs.ntg.dist = { type: "normal", mean: 0.95, sd: 0.1 };
    const result = validateCase(c);
    expect(result.ok).toBe(true);
    expect(messages(c)).toEqual([
      ["truncation", "inputs.ntg.dist", "Net-to-gross: 30.9% of the fitted distribution lies outside its limits, so the run uses P90 (low) 0.802, P50 0.910 and P10 (high) 0.981."],
    ]);
    const ntg = result.prepared!.inputs.ntg!;
    expect(ntg.excluded).toBeCloseTo(0.3085375387259869, 10);
    expect(ntg.effective.p10).toBeLessThan(1);
  });

  it("2. an entered P50 more than 5% from the fitted median", () => {
    const c = demo();
    c.inputs.area.dist = { type: "lognormal", p90: 10.61, p50: 13, p10: 19.95 };
    expect(messages(c)).toEqual([
      ["p50-mismatch", "inputs.area.dist.p50", "Area: the entered P50 (13.0 km²) is 10.6% from the fitted median (14.5 km²). P90 (low) and P10 (high) set the fit, so check the entries."],
    ]);
  });

  it("3. a run that has not settled is reported by the run itself", async () => {
    const { runCase } = await import("../src/run");
    const c = demo();
    c.simulation.runs = 1000;
    const result = runCase(c);
    if (!result.ok) throw new Error("expected a run");
    const warning = result.warnings.find((message) => message.rule === "not-settled")!;
    expect(warning.field).toBe("simulation.runs");
    expect(warning.text).toMatch(/^The run has not settled: the widest interval is ±\d+(\.\d+)?%\. About [\d,]+ runs would settle it\.$/);
    expect(warning.text).toBe(
      `The run has not settled: the widest interval is ±${formatPercent(result.settled.widest)}. About ${formatCount(result.settled.suggestedRuns!)} runs would settle it.`,
    );
  });

  it("4. a positive porosity and water saturation correlation", () => {
    const c = demo();
    c.correlations[0].spearman = 0.3;
    expect(messages(c)).toEqual([
      ["positive-porosity-sw", "correlations.0", "Porosity and water saturation are positively correlated. Clastic water-wet rock usually shows a negative correlation, so check the sign."],
    ]);
  });

  it("5. more than 1% of the density distribution outside 0.70 to 1.05 t/m³", () => {
    const c = demo();
    c.inputs.density = { unit: "t/m3", dist: { type: "triangular", min: 0.5, mode: 0.85, max: 0.95 } };
    c.units.output = "Mt";
    expect(messages(c)).toEqual([
      ["density-range", "inputs.density.dist", "Oil density: 25.4% of the distribution lies outside 0.70 to 1.05 t/m³ (about 70 to 3 °API), the span from condensate to extra-heavy oil."],
    ]);
    const typical = demo();
    typical.inputs.density = { unit: "sg", dist: { type: "triangular", min: 0.8, mode: 0.85, max: 0.9 } };
    expect(messages(typical)).toEqual([]);
  });
});
