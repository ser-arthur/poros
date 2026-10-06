import { standardNormalQuantile } from "./normal";
import { RADIX_THRESHOLD, argsort } from "./order";

export const Z_999 = 3.2905267314919255;

export function sorted(values: Float64Array): Float64Array {
  if (values.length < RADIX_THRESHOLD) return values.slice().sort();
  const order = argsort(values);
  const out = new Float64Array(values.length);
  for (let k = 0; k < values.length; k++) out[k] = values[order[k]];
  return out;
}

export function ranksFromOrder(order: Uint32Array, values: Float64Array): Float64Array {
  const n = order.length;
  const ranks = new Float64Array(n);
  let start = 0;
  while (start < n) {
    const value = values[order[start]];
    let end = start;
    while (end + 1 < n && values[order[end + 1]] === value) end++;
    const rank = (start + end) / 2;
    for (let k = start; k <= end; k++) ranks[order[k]] = rank;
    start = end + 1;
  }
  return ranks;
}

export type Ordered = { order: Uint32Array; sorted: Float64Array; ranks: Float64Array };

export function ordered(values: Float64Array): Ordered {
  const order = argsort(values);
  const out = new Float64Array(values.length);
  for (let k = 0; k < values.length; k++) out[k] = values[order[k]];
  return { order, sorted: out, ranks: ranksFromOrder(order, values) };
}

export function percentile(sortedValues: Float64Array, p: number): number {
  const n = sortedValues.length;
  const h = (n - 1) * p;
  const low = Math.floor(h);
  if (low >= n - 1) return sortedValues[n - 1];
  return sortedValues[low] + (h - low) * (sortedValues[low + 1] - sortedValues[low]);
}

export function mean(values: ArrayLike<number>): number {
  let sum = 0;
  let compensation = 0;
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    const total = sum + value;
    compensation += Math.abs(sum) >= Math.abs(value) ? sum - total + value : value - total + sum;
    sum = total;
  }
  return (sum + compensation) / values.length;
}

export function standardDeviation(values: ArrayLike<number>, centre = mean(values)): number {
  let sum = 0;
  let compensation = 0;
  for (let i = 0; i < values.length; i++) {
    const deviation = values[i] - centre;
    const square = deviation * deviation;
    const total = sum + square;
    compensation += sum >= square ? sum - total + square : square - total + sum;
    sum = total;
  }
  return Math.sqrt((sum + compensation) / (values.length - 1));
}

export type Interval = [number, number];

export function orderStatisticInterval(sortedValues: Float64Array, p: number, z = Z_999): Interval {
  const n = sortedValues.length;
  const half = z * Math.sqrt(n * p * (1 - p));
  const lower = Math.max(Math.floor(n * p - half) - 1, 0);
  const upper = Math.min(Math.ceil(n * p + half) - 1, n - 1);
  return [sortedValues[lower], sortedValues[upper]];
}

export function meanInterval(centre: number, sd: number, n: number, z = Z_999): Interval {
  const half = (z * sd) / Math.sqrt(n);
  return [centre - half, centre + half];
}

export type Summary = {
  runs: number;
  p90: number;
  p50: number;
  p10: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  swanson: number;
  ratio: number;
  intervals: { p90: Interval; p50: Interval; p10: Interval; mean: Interval };
};

export function summarise(values: Float64Array, sortedValues = sorted(values)): Summary {
  const n = values.length;
  const centre = mean(values);
  const sd = standardDeviation(values, centre);
  const p90 = percentile(sortedValues, 0.1);
  const p50 = percentile(sortedValues, 0.5);
  const p10 = percentile(sortedValues, 0.9);
  return {
    runs: n,
    p90,
    p50,
    p10,
    mean: centre,
    sd,
    min: sortedValues[0],
    max: sortedValues[n - 1],
    swanson: 0.3 * p90 + 0.4 * p50 + 0.3 * p10,
    ratio: p10 / p90,
    intervals: {
      p90: orderStatisticInterval(sortedValues, 0.1),
      p50: orderStatisticInterval(sortedValues, 0.5),
      p10: orderStatisticInterval(sortedValues, 0.9),
      mean: meanInterval(centre, sd, n),
    },
  };
}

export const SETTLED_TOLERANCE = 0.01;

export type Settled = { settled: boolean; widest: number; suggestedRuns: number | null };

export function settledState(summary: Summary, maximumRuns = 1_000_000): Settled {
  const spread = (value: number, [low, high]: Interval) => Math.max(value - low, high - value) / Math.abs(value);
  const widest = Math.max(
    spread(summary.p90, summary.intervals.p90),
    spread(summary.p50, summary.intervals.p50),
    spread(summary.p10, summary.intervals.p10),
  );
  if (widest <= SETTLED_TOLERANCE) return { settled: true, widest, suggestedRuns: null };
  const needed = summary.runs * (widest / SETTLED_TOLERANCE) ** 2;
  const magnitude = 10 ** Math.floor(Math.log10(needed));
  return { settled: false, widest, suggestedRuns: Math.min(Math.ceil(needed / magnitude) * magnitude, maximumRuns) };
}

export type Exceedance = { probability: Float64Array; value: Float64Array };

export function exceedance(sortedValues: Float64Array, points = 1001): Exceedance {
  const probability = new Float64Array(points);
  const value = new Float64Array(points);
  for (let i = 0; i < points; i++) {
    const cumulative = i / (points - 1);
    probability[i] = 1 - cumulative;
    value[i] = percentile(sortedValues, cumulative);
  }
  return { probability, value };
}

export const HISTOGRAM_BIN_CAP = 60;

export type Histogram = { edges: Float64Array; counts: Uint32Array; share: Float64Array; width: number };

export function histogram(sortedValues: Float64Array, cap = HISTOGRAM_BIN_CAP): Histogram {
  const n = sortedValues.length;
  const low = sortedValues[0];
  const high = sortedValues[n - 1];
  const range = high - low;
  const iqr = percentile(sortedValues, 0.75) - percentile(sortedValues, 0.25);
  const fdWidth = (2 * iqr) / Math.cbrt(n);
  const bins = range > 0 && fdWidth > 0 ? Math.min(cap, Math.max(1, Math.ceil(range / fdWidth))) : 1;
  const width = range > 0 ? range / bins : 1;
  const edges = new Float64Array(bins + 1);
  for (let i = 0; i <= bins; i++) edges[i] = low + i * width;
  edges[bins] = range > 0 ? high : low + width;
  const counts = new Uint32Array(bins);
  for (let i = 0; i < n; i++) {
    const bin = Math.min(Math.floor((sortedValues[i] - low) / width), bins - 1);
    counts[bin]++;
  }
  const share = new Float64Array(bins);
  for (let i = 0; i < bins; i++) share[i] = (100 * counts[i]) / n;
  return { edges, counts, share, width };
}

export type ConvergencePoint = {
  runs: number;
  p90: number;
  p50: number;
  p10: number;
  mean: number;
  intervals: { p90: Interval; p50: Interval; p10: Interval; mean: Interval };
};

export function checkpoints(total: number, count = 20, first = 1000): number[] {
  if (total <= first) return [total];
  const out = new Set<number>();
  for (let i = 0; i < count; i++) {
    out.add(Math.round(first * (total / first) ** (i / (count - 1))));
  }
  out.add(total);
  return [...out].sort((a, b) => a - b);
}

export function convergence(values: Float64Array, count = 20): ConvergencePoint[] {
  return checkpoints(values.length, count).map((runs) => {
    const prefix = values.subarray(0, runs);
    const summary = summarise(prefix);
    return {
      runs,
      p90: summary.p90,
      p50: summary.p50,
      p10: summary.p10,
      mean: summary.mean,
      intervals: summary.intervals,
    };
  });
}

export type LogNormalFit = { mu: number; sigma: number; excluded: number };

export function lognormalFit(values: ArrayLike<number>): LogNormalFit {
  let count = 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > 0) {
      sum += Math.log(values[i]);
      count++;
    }
  }
  const mu = sum / count;
  let squares = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > 0) squares += (Math.log(values[i]) - mu) ** 2;
  }
  return { mu, sigma: Math.sqrt(squares / (count - 1)), excluded: values.length - count };
}

export function lognormalQuantile(fit: LogNormalFit, cumulative: number): number {
  return Math.exp(fit.mu + fit.sigma * standardNormalQuantile(cumulative));
}

export const LOG_PROBABILITY_POINTS = [0.99, 0.98, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01];

export type LogProbabilityPoint = { exceedance: number; score: number; value: number; fitted: number };

export function logProbability(sortedValues: Float64Array, fit = lognormalFit(sortedValues)): LogProbabilityPoint[] {
  return LOG_PROBABILITY_POINTS.map((chance) => ({
    exceedance: chance,
    score: standardNormalQuantile(1 - chance),
    value: percentile(sortedValues, 1 - chance),
    fitted: lognormalQuantile(fit, 1 - chance),
  }));
}

export function rankPositions(values: Float64Array): Float64Array {
  return ranksFromOrder(argsort(values), values);
}

export function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - ma;
    const db = b[i] - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

export function spearman(a: Float64Array, b: Float64Array): number {
  return pearson(rankPositions(a), rankPositions(b));
}
