import { describe, expect, it } from "vitest";
import {
  Beta,
  Fixed,
  LogNormal,
  type Model,
  Normal,
  Triangular,
  Truncated,
  Uniform,
  Z90,
  betaTable,
  betaTableSize,
  clearBetaTables,
  densityCurve,
  fit,
  pert,
  solveBeta,
} from "../src/distributions";

const relative = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const unit = { min: 0, max: 1 };
const open = { min: 0, max: Infinity };

function integrate(f: (x: number) => number, a: number, b: number, steps = 20_000): number {
  const h = (b - a) / steps;
  let total = f(a) + f(b);
  for (let i = 1; i < steps; i++) total += f(a + i * h) * (i % 2 ? 4 : 2);
  return (total * h) / 3;
}

function fitted(result: ReturnType<typeof fit>): Model {
  if (!result.ok) throw new Error(result.reason);
  return result.model;
}

describe("fitting from P90 and P10", () => {
  const cases = [
    { name: "area, lognormal", dist: { type: "lognormal" as const, p90: 10.61, p10: 19.95 }, support: open },
    { name: "thickness, lognormal", dist: { type: "lognormal" as const, p90: 21.59, p10: 28.6 }, support: open },
    { name: "NTG, beta", dist: { type: "beta" as const, p90: 0.517, p10: 0.777 }, support: unit },
    { name: "porosity, beta", dist: { type: "beta" as const, p90: 0.183, p10: 0.279 }, support: unit },
    { name: "Sw, beta", dist: { type: "beta" as const, p90: 0.224, p10: 0.483 }, support: unit },
    { name: "skewed beta", dist: { type: "beta" as const, p90: 0.01, p10: 0.2 }, support: unit },
    { name: "porosity in percent, beta", dist: { type: "beta" as const, p90: 18.3, p10: 27.9 }, support: { min: 0, max: 100 } },
    { name: "Boi, normal", dist: { type: "normal" as const, p90: 1.04, p10: 1.16 }, support: { min: 1, max: Infinity } },
  ];

  it.each(cases)("reproduces the entered P90 and P10 to 1e-9 ($name)", ({ dist, support }) => {
    const model = fitted(fit(dist, support));
    expect(relative(model.quantile(0.1), dist.p90)).toBeLessThanOrEqual(1e-9);
    expect(relative(model.quantile(0.9), dist.p10)).toBeLessThanOrEqual(1e-9);
  });

  it("finds the same beta parameters as SciPy", () => {
    const expected: [number, number, number, number][] = [
      [0.517, 0.777, 14.070071761534402, 7.570526353175073],
      [0.183, 0.279, 28.862290139237608, 96.58872801301392],
      [0.224, 0.483, 7.648108993103727, 14.180547759831565],
      [0.01, 0.2, 0.9924990085261075, 10.26408685348596],
      [0.8, 0.99, 10.26408685348596, 0.9924990085261075],
    ];
    for (const [p90, p10, alpha, beta] of expected) {
      const solved = solveBeta(p90, p10);
      expect(solved).not.toBeNull();
      expect(relative(solved!.alpha, alpha)).toBeLessThan(1e-7);
      expect(relative(solved!.beta, beta)).toBeLessThan(1e-7);
    }
  });

  it("lands every demo median within 0.21% of its entered P50", () => {
    const demo: [Parameters<typeof fit>[0], number, { min: number; max: number }][] = [
      [{ type: "lognormal", p90: 10.61, p10: 19.95 }, 14.55, open],
      [{ type: "lognormal", p90: 21.59, p10: 28.6 }, 24.85, open],
      [{ type: "beta", p90: 0.517, p10: 0.777 }, 0.655, unit],
      [{ type: "beta", p90: 0.183, p10: 0.279 }, 0.229, unit],
      [{ type: "beta", p90: 0.224, p10: 0.483 }, 0.345, unit],
    ];
    for (const [dist, p50, support] of demo) {
      const result = fit(dist, support);
      if (!result.ok) throw new Error(result.reason);
      expect(relative(result.median, p50)).toBeLessThan(0.0021);
    }
  });

  it("uses z = 1.2815515655446 for the 90th percentile, within a rounding step of SciPy's value", () => {
    expect(Math.abs(Z90 - 1.2815515655446004)).toBeLessThan(1e-15);
  });
});

describe("fitting from other entry modes", () => {
  it("fits a lognormal from its mean and standard deviation", () => {
    const model = fitted(fit({ type: "lognormal", mean: 15, sd: 3.75 }, open));
    expect(relative(model.mean, 15)).toBeLessThan(1e-12);
    expect(relative(model.sd, 3.75)).toBeLessThan(1e-12);
  });

  it("fits a beta from its mean and standard deviation", () => {
    const model = fitted(fit({ type: "beta", mean: 0.23, sd: 0.0375 }, unit)) as Beta;
    expect(relative(model.alpha, 28.73568888888889)).toBeLessThan(1e-12);
    expect(relative(model.beta, 96.2020888888889)).toBeLessThan(1e-12);
  });

  it("agrees with the moment fit to within 0.1% when fitted from percentiles", () => {
    const moments = fitted(fit({ type: "beta", mean: 0.23, sd: 0.0375 }, unit));
    const percentiles = fitted(
      fit({ type: "beta", p90: moments.quantile(0.1), p10: moments.quantile(0.9) }, unit),
    ) as Beta;
    const reference = moments as Beta;
    expect(relative(percentiles.alpha, reference.alpha)).toBeLessThan(1e-3);
    expect(relative(percentiles.beta, reference.beta)).toBeLessThan(1e-3);
  });

  it("builds normal, triangular, PERT, uniform and fixed models directly", () => {
    expect(fitted(fit({ type: "normal", mean: 1.1, sd: 0.05 }, open))).toBeInstanceOf(Normal);
    expect(fitted(fit({ type: "triangular", min: 1, mode: 1.1, max: 1.2 }, open))).toBeInstanceOf(Triangular);
    expect(fitted(fit({ type: "pert", min: 1, mode: 1.1, max: 1.2 }, open)).kind).toBe("pert");
    expect(fitted(fit({ type: "uniform", min: 1.35, max: 1.6 }, open))).toBeInstanceOf(Uniform);
    expect(fitted(fit({ type: "fixed", value: 0.65 }, unit))).toBeInstanceOf(Fixed);
  });

  it("reports the median of each fit", () => {
    const triangular = fit({ type: "triangular", min: 1, mode: 1.1, max: 1.2 }, open);
    expect(triangular.ok && triangular.median).toBeCloseTo(1.1, 12);
    const normal = fit({ type: "normal", p90: 1.04, p10: 1.16 }, open);
    expect(normal.ok && normal.median).toBeCloseTo(1.1, 12);
    const lognormal = fit({ type: "lognormal", mean: 15, sd: 3.75 }, open);
    expect(lognormal.ok && lognormal.median).toBeCloseTo(15 / Math.sqrt(1 + 0.0625), 12);
  });

  it("refuses fits that cannot exist, with a reason", () => {
    const reasons = [
      fit({ type: "lognormal", p90: 0, p10: 0.5 }, unit),
      fit({ type: "beta", p90: 10, p10: 20 }, open),
      fit({ type: "beta", mean: 0.5, sd: 0.6 }, unit),
      fit({ type: "beta", p90: 0, p10: 0.5 }, unit),
      fit({ type: "beta", p90: 1e-12, p10: 0.999999999999 }, unit),
    ].map((result) => (result.ok ? "ok" : result.reason));
    expect(reasons).toEqual([
      "lognormal-needs-positive",
      "beta-needs-range",
      "beta-sd-too-large",
      "beta-needs-interior",
      "beta-no-solution",
    ]);
  });
});

describe("moments match closed forms", () => {
  const models: [string, Model, number, number][] = [
    ["normal", new Normal(1.1, 0.05), 0.7, 1.5],
    ["lognormal", fitted(fit({ type: "lognormal", p90: 10.61, p10: 19.95 }, open)), 0, 80],
    ["beta", new Beta(14.070071761534402, 7.570526353175073), 0, 1],
    ["PERT", pert(1, 1.1, 1.2), 1, 1.2],
    ["triangular", new Triangular(1.5, 2.5, 3.5), 1.5, 3.5],
    ["uniform", new Uniform(1.35, 1.6), 1.35, 1.6],
  ];

  it.each(models)("integrates to one with the stated mean and sd (%s)", (_name, model, a, b) => {
    const mass = integrate((x) => model.pdf(x), a, b);
    const mean = integrate((x) => x * model.pdf(x), a, b);
    const variance = integrate((x) => (x - model.mean) ** 2 * model.pdf(x), a, b);
    expect(mass).toBeCloseTo(1, 6);
    expect(relative(mean, model.mean)).toBeLessThan(1e-6);
    expect(relative(Math.sqrt(variance), model.sd)).toBeLessThan(1e-5);
  });

  it("matches SciPy's lognormal moments for the demo area", () => {
    const model = fitted(fit({ type: "lognormal", p90: 10.61, p10: 19.95 }, open));
    expect(relative(model.mean, 14.997122315704699)).toBeLessThan(1e-12);
    expect(relative(model.sd, 3.7513820155297672)).toBeLessThan(1e-12);
  });

  it.each(models)("inverts its own cdf (%s)", (_name, model) => {
    for (const p of [0.001, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999]) {
      expect(model.cdf(model.quantile(p))).toBeCloseTo(p, 10);
    }
  });

  it("gives triangular and uniform cdfs and densities their edge values", () => {
    const triangular = new Triangular(1, 1.1, 1.2);
    expect([triangular.cdf(0.5), triangular.cdf(1.3), triangular.pdf(0.9)]).toEqual([0, 1, 0]);
    expect(triangular.pdf(1.1)).toBeCloseTo(10, 12);
    const uniform = new Uniform(1, 2);
    expect([uniform.cdf(0), uniform.cdf(3), uniform.pdf(3), uniform.pdf(1.5)]).toEqual([0, 1, 0, 1]);
    const lognormal = new LogNormal(0, 1);
    expect([lognormal.cdf(-1), lognormal.pdf(0)]).toEqual([0, 0]);
  });

  it("treats a fixed value as a single point", () => {
    const model = new Fixed(0.65);
    expect([model.cdf(0.6), model.cdf(0.65), model.pdf(), model.quantile(), model.sampleQuantile(), model.sd]).toEqual([0, 1, 0, 0.65, 0.65, 0]);
  });
});

describe("beta quantile table", () => {
  const shapes: [string, Beta][] = [
    ["NTG-like", new Beta(14.070071761534402, 7.570526353175073)],
    ["porosity-like", new Beta(28.862290139237608, 96.58872801301392)],
    ["very skewed", new Beta(0.9924990085261075, 10.26408685348596)],
    ["PERT for Boi", pert(1, 1.1, 1.2)],
    ["U-shaped", new Beta(0.5, 0.5)],
    ["steep J-shaped", new Beta(0.3, 4)],
  ];

  it.each(shapes)("matches exact quantiles to 1e-6 relative across the whole range (%s)", (_name, model) => {
    let worst = 0;
    let checked = 0;
    for (let i = 1; i < 50_000; i++) {
      const p = i / 50_000;
      worst = Math.max(worst, relative(model.sampleQuantile(p), model.quantile(p)));
      checked++;
    }
    for (const p of [1e-12, 1e-10, 5e-10, 1 - 5e-10, 1 - 1e-10]) {
      expect(model.sampleQuantile(p)).toBe(model.quantile(p));
      checked++;
    }
    expect(checked).toBe(49_999 + 5);
    expect(worst).toBeLessThan(1e-6);
  });

  it("falls back to the exact quantile where the table underflows to zero", () => {
    const model = new Beta(0.004, 2);
    for (const p of [1e-9, 1e-6, 0.01]) {
      const value = model.sampleQuantile(p);
      expect(value).toBe(model.quantile(p));
    }
  });

  it("agrees with SciPy's beta quantile for the NTG fit", () => {
    const model = new Beta(14.070071761534402, 7.570526353175073);
    const ps = [1e-9, 0.001, 0.1, 0.5, 0.9, 0.999, 1 - 1e-9];
    const scipy = [0.10847966163250483, 0.32603479899101845, 0.5169999999999997, 0.6548747293735231, 0.7770000000000001, 0.9019909603791055, 0.9861764373987499];
    ps.forEach((p, i) => expect(relative(model.quantile(p), scipy[i]!)).toBeLessThan(1e-12));
  });

  it("caches tables per shape and keeps at most 32", () => {
    clearBetaTables();
    const first = betaTable(2, 3);
    expect(betaTable(2, 3)).toBe(first);
    for (let i = 0; i < 40; i++) betaTable(2 + i / 10, 5);
    expect(betaTableSize()).toBe(32);
    clearBetaTables();
    expect(betaTableSize()).toBe(0);
  });
});

describe("truncation at physical limits", () => {
  it("never places a sample outside the limits, and never clamps", () => {
    const ntg = new Truncated(new Normal(0.65, 0.1), 0, 1);
    const u = new Float64Array(100_001).map((_, i) => (i + 0.5) / 100_001);
    const values = ntg.sample(u);
    let outside = 0;
    for (const value of values) if (!(value > 0 && value < 1)) outside++;
    expect(values).toHaveLength(100_001);
    expect(outside).toBe(0);
  });

  it("reports the share of the fitted distribution outside the limits", () => {
    const ntg = new Truncated(new Normal(0.65, 0.1), 0, 1);
    expect(relative(ntg.excluded, 0.00023262911919553084)).toBeLessThan(1e-9);
  });

  it("holds Boi at 1.0 or above with the right shape", () => {
    const boi = new Truncated(new Normal(1.1, 0.1), 1, Infinity);
    expect(boi.quantile(1e-12)).toBeGreaterThanOrEqual(1);
    expect(boi.cdf(boi.quantile(0.3))).toBeCloseTo(0.3, 12);
    expect(boi.cdf(0.9)).toBe(0);
    expect(boi.cdf(Infinity)).toBe(1);
    expect(boi.pdf(0.99)).toBe(0);
    expect(boi.pdf(1.1)).toBeCloseTo(new Normal(1.1, 0.1).pdf(1.1) / boi.retained, 12);
  });

  it("leaves a distribution inside its limits untouched", () => {
    const triangular = new Truncated(new Triangular(1, 1.1, 1.2), 1, Infinity);
    expect(triangular.excluded).toBe(0);
    expect(triangular.percentiles().p50).toBeCloseTo(1.1, 12);
  });

  it("applies tighter bounds than the physical limits", () => {
    const porosity = new Truncated(new Beta(28.862290139237608, 96.58872801301392), 0, 0.25);
    const { p10 } = porosity.percentiles();
    expect(p10).toBeLessThan(0.25);
    expect(porosity.excluded).toBeGreaterThan(0.1);
  });
});

describe("density curve", () => {
  it("covers the distribution and integrates to about one", () => {
    const curve = densityCurve(new Truncated(new Beta(14.070071761534402, 7.570526353175073), 0, 1), 401);
    expect(curve.x).toHaveLength(401);
    let area = 0;
    for (let i = 1; i < 401; i++) area += ((curve.y[i]! + curve.y[i - 1]!) / 2) * (curve.x[i]! - curve.x[i - 1]!);
    expect(area).toBeGreaterThan(0.99);
    expect(area).toBeLessThan(1.001);
  });
});
