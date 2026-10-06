import { describe, expect, it } from "vitest";
import vectors from "./fixtures/numpy-statistics.json";
import {
  LOG_PROBABILITY_POINTS,
  checkpoints,
  convergence,
  exceedance,
  histogram,
  logProbability,
  lognormalFit,
  lognormalQuantile,
  mean,
  orderStatisticInterval,
  pearson,
  percentile,
  rankPositions,
  settledState,
  sorted,
  spearman,
  standardDeviation,
  summarise,
} from "../src/statistics";
import { stream } from "../src/rng";
import { monteCarlo } from "../src/sampling";

const relative = (a: number, b: number) => (b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b));

type Described = {
  values: number[];
  percentiles: Record<string, number>;
  mean: number;
  sd: number;
  intervals: Record<string, number[]>;
};

const arrays = ["lognormal", "normal", "ties"] as const;

describe("matches NumPy on fixed arrays to 1e-12", () => {
  it.each(arrays)("percentiles, Hyndman–Fan type 7 (%s)", (name) => {
    const data = vectors[name] as Described;
    const ordered = sorted(Float64Array.from(data.values));
    const entries = Object.entries(data.percentiles);
    expect(entries).toHaveLength(9);
    for (const [p, expected] of entries) {
      expect(relative(percentile(ordered, Number(p)), expected)).toBeLessThanOrEqual(1e-12);
    }
  });

  it.each(arrays)("mean and sample standard deviation (%s)", (name) => {
    const data = vectors[name] as Described;
    const values = Float64Array.from(data.values);
    expect(relative(mean(values), data.mean)).toBeLessThanOrEqual(1e-12);
    expect(relative(standardDeviation(values), data.sd)).toBeLessThanOrEqual(1e-12);
  });

  it.each(arrays)("99.9% order-statistic intervals, as the reference computes them (%s)", (name) => {
    const data = vectors[name] as Described;
    const ordered = sorted(Float64Array.from(data.values));
    for (const [p, [low, high]] of Object.entries(data.intervals)) {
      expect(orderStatisticInterval(ordered, Number(p))).toEqual([low, high]);
    }
  });

  it("Spearman and Pearson correlations", () => {
    const x = Float64Array.from(vectors.lognormal.values);
    const y = Float64Array.from(vectors.rank.lognormal.partner);
    expect(relative(spearman(x, y), vectors.rank.lognormal.spearman)).toBeLessThanOrEqual(1e-12);
    expect(relative(pearson(x, y), vectors.rank.lognormal.pearson)).toBeLessThanOrEqual(1e-12);
  });

  it("average ranks for ties", () => {
    const ties = Float64Array.from(vectors.ties.values);
    expect(Array.from(rankPositions(ties))).toEqual(vectors.rank.ties.ranks);
    const partner = Float64Array.from(vectors.rank.ties.partner);
    expect(relative(spearman(ties, partner), vectors.rank.ties.spearman)).toBeLessThanOrEqual(1e-12);
  });
});

describe("summary numbers", () => {
  const values = Float64Array.from(vectors.lognormal.values);
  const summary = summarise(values);

  it("reports P90 as the 10th percentile and P10 as the 90th", () => {
    expect(summary.p90).toBe(vectors.lognormal.percentiles["0.1"]);
    expect(summary.p10).toBe(vectors.lognormal.percentiles["0.9"]);
    expect(summary.p90).toBeLessThan(summary.p50);
    expect(summary.p50).toBeLessThan(summary.p10);
  });

  it("computes Swanson's mean and the P10/P90 ratio", () => {
    expect(summary.swanson).toBeCloseTo(0.3 * summary.p90 + 0.4 * summary.p50 + 0.3 * summary.p10, 12);
    expect(summary.ratio).toBeCloseTo(summary.p10 / summary.p90, 12);
  });

  it("brackets every value with its interval", () => {
    for (const key of ["p90", "p50", "p10", "mean"] as const) {
      const [low, high] = summary.intervals[key];
      expect(low).toBeLessThanOrEqual(summary[key]);
      expect(high).toBeGreaterThanOrEqual(summary[key]);
    }
    expect(summary.min).toBe(Math.min(...vectors.lognormal.values));
    expect(summary.max).toBe(Math.max(...vectors.lognormal.values));
  });

  it("contains the true percentile in about 99.9% of intervals", () => {
    let held = 0;
    const trials = 300;
    for (let trial = 0; trial < trials; trial++) {
      const u = monteCarlo(stream(trial, "coverage"), 2000);
      const ordered = sorted(u);
      for (const p of [0.1, 0.5, 0.9]) {
        const [low, high] = orderStatisticInterval(ordered, p);
        if (low <= p && p <= high) held++;
      }
    }
    expect(held).toBeGreaterThanOrEqual(3 * trials - 4);
  });
});

describe("settled runs", () => {
  it("counts a run as settled when every interval is within ±1%", () => {
    const u = monteCarlo(stream(1, "settle"), 400_000).map((value) => 100 + value);
    const state = settledState(summarise(u));
    expect(state.settled).toBe(true);
    expect(state.suggestedRuns).toBeNull();
    expect(state.widest).toBeLessThan(0.01);
  });

  it("suggests a run count when it has not settled", () => {
    const u = monteCarlo(stream(1, "settle"), 1000).map((value) => Math.exp(3 * value));
    const state = settledState(summarise(u));
    expect(state.settled).toBe(false);
    expect(state.widest).toBeGreaterThan(0.01);
    const n = 1000 * (state.widest / 0.01) ** 2;
    expect(state.suggestedRuns!).toBeGreaterThanOrEqual(n);
    expect(state.suggestedRuns!).toBeLessThan(n * 10);
  });

  it("caps the suggestion at the run limit", () => {
    const u = monteCarlo(stream(1, "settle"), 1000).map((value) => Math.exp(30 * value));
    expect(settledState(summarise(u)).suggestedRuns).toBe(1_000_000);
  });
});

describe("curves", () => {
  const ordered = sorted(Float64Array.from(vectors.lognormal.values));

  it("reads 1,001 exceedance points from the sorted results", () => {
    const curve = exceedance(ordered);
    expect(curve.probability).toHaveLength(1001);
    expect(curve.probability[0]).toBe(1);
    expect(curve.probability[1000]).toBe(0);
    expect(curve.value[0]).toBe(ordered[0]);
    expect(curve.value[1000]).toBe(ordered[ordered.length - 1]);
    expect(curve.value[100]).toBeCloseTo(percentile(ordered, 0.1), 12);
    for (let i = 1; i < 1001; i++) expect(curve.value[i]).toBeGreaterThanOrEqual(curve.value[i - 1]);
  });

  it("bins by the Freedman–Diaconis rule, capped at 60", () => {
    const small = histogram(ordered);
    const total = small.counts.reduce((a, b) => a + b, 0);
    expect(total).toBe(ordered.length);
    expect(small.edges[0]).toBe(ordered[0]);
    expect(small.edges[small.edges.length - 1]).toBe(ordered[ordered.length - 1]);
    const iqr = percentile(ordered, 0.75) - percentile(ordered, 0.25);
    const expectedBins = Math.ceil((ordered[ordered.length - 1] - ordered[0]) / ((2 * iqr) / Math.cbrt(ordered.length)));
    expect(small.counts).toHaveLength(Math.min(60, expectedBins));
    const shares = small.share.reduce((a, b) => a + b, 0);
    expect(shares).toBeCloseTo(100, 10);
    const large = histogram(sorted(monteCarlo(stream(4, "bins"), 200_000).map((u) => Math.exp(4 * u))));
    expect(large.counts).toHaveLength(60);
  });

  it("puts identical results in one bin", () => {
    const flat = histogram(new Float64Array(1000).fill(208.4));
    expect(Array.from(flat.counts)).toEqual([1000]);
    expect(flat.share[0]).toBe(100);
  });

  it("fits the lognormal diagnostic and ignores values at or below zero", () => {
    const fitted = lognormalFit(Float64Array.from([0, ...vectors.lognormal.values]));
    expect(fitted.excluded).toBe(1);
    expect(fitted.mu).toBeCloseTo(5.3, 1);
    expect(fitted.sigma).toBeCloseTo(0.4, 1);
    expect(lognormalQuantile(fitted, 0.5)).toBeCloseTo(Math.exp(fitted.mu), 10);
  });

  it("returns log-probability points from 99% to 1%", () => {
    const points = logProbability(ordered);
    expect(points.map((point) => point.exceedance)).toEqual(LOG_PROBABILITY_POINTS);
    expect(points[0].exceedance).toBe(0.99);
    expect(points[points.length - 1].exceedance).toBe(0.01);
    const middle = points.find((point) => point.exceedance === 0.5)!;
    expect(middle.score).toBeCloseTo(0, 12);
    expect(middle.value).toBe(percentile(ordered, 0.5));
  });
});

describe("convergence trace", () => {
  it("places 20 checkpoints evenly on a log scale from 1,000 runs to the total", () => {
    const points = checkpoints(200_000);
    expect(points).toHaveLength(20);
    expect(points[0]).toBe(1000);
    expect(points[19]).toBe(200_000);
    const ratios = points.slice(1).map((value, i) => value / points[i]);
    for (const ratio of ratios) expect(ratio).toBeCloseTo(200 ** (1 / 19), 2);
  });

  it("collapses to one checkpoint at 1,000 runs", () => {
    expect(checkpoints(1000)).toEqual([1000]);
  });

  it("recomputes P90, P50, P10 and mean at each checkpoint", () => {
    const values = monteCarlo(stream(8, "trace"), 50_000).map((u) => Math.exp(u));
    const trace = convergence(values);
    expect(trace).toHaveLength(20);
    const last = trace[trace.length - 1];
    const whole = summarise(values);
    expect(last.runs).toBe(50_000);
    expect(last.p50).toBe(whole.p50);
    expect(last.mean).toBe(whole.mean);
    const first = summarise(values.subarray(0, 1000));
    expect(trace[0].p10).toBe(first.p10);
  });
});
