import betaCdf from "@stdlib/stats-base-dists-beta-cdf";
import betaPdf from "@stdlib/stats-base-dists-beta-pdf";
import betaQuantile from "@stdlib/stats-base-dists-beta-quantile";
import normalCdf from "@stdlib/stats-base-dists-normal-cdf";
import { standardNormalQuantile } from "./normal";
import type { Distribution } from "./types";

export const Z90 = standardNormalQuantile(0.9);
const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);

export const TABLE_INTERVALS = 8192;
export const TABLE_Z_LIMIT = 6;
const TABLE_STEP = (2 * TABLE_Z_LIMIT) / TABLE_INTERVALS;
const TABLE_CACHE_SIZE = 32;

export type DistributionKind = "fixed" | "normal" | "lognormal" | "beta" | "pert" | "triangular" | "uniform";

export interface Model {
  readonly kind: DistributionKind;
  readonly lower: number;
  readonly upper: number;
  readonly mean: number;
  readonly sd: number;
  cdf(x: number): number;
  pdf(x: number): number;
  quantile(p: number): number;
  sampleQuantile(p: number): number;
}

export class Fixed implements Model {
  readonly kind = "fixed";
  readonly lower: number;
  readonly upper: number;
  readonly mean: number;
  readonly sd = 0;

  constructor(readonly value: number) {
    this.lower = value;
    this.upper = value;
    this.mean = value;
  }

  cdf(x: number): number {
    return x < this.value ? 0 : 1;
  }

  pdf(): number {
    return 0;
  }

  quantile(): number {
    return this.value;
  }

  sampleQuantile(): number {
    return this.value;
  }
}

export class Normal implements Model {
  readonly kind = "normal";
  readonly lower = -Infinity;
  readonly upper = Infinity;
  readonly mean: number;
  readonly sd: number;

  constructor(readonly mu: number, readonly sigma: number) {
    this.mean = mu;
    this.sd = sigma;
  }

  cdf(x: number): number {
    return normalCdf(x, this.mu, this.sigma);
  }

  pdf(x: number): number {
    const z = (x - this.mu) / this.sigma;
    return Math.exp(-0.5 * z * z) / (this.sigma * SQRT_TWO_PI);
  }

  quantile(p: number): number {
    return this.mu + this.sigma * standardNormalQuantile(p);
  }

  sampleQuantile(p: number): number {
    return this.mu + this.sigma * standardNormalQuantile(p);
  }
}

export class LogNormal implements Model {
  readonly kind = "lognormal";
  readonly lower = 0;
  readonly upper = Infinity;
  readonly mean: number;
  readonly sd: number;

  constructor(readonly mu: number, readonly sigma: number) {
    this.mean = Math.exp(mu + (sigma * sigma) / 2);
    this.sd = this.mean * Math.sqrt(Math.expm1(sigma * sigma));
  }

  cdf(x: number): number {
    return x <= 0 ? 0 : normalCdf(Math.log(x), this.mu, this.sigma);
  }

  pdf(x: number): number {
    if (x <= 0) return 0;
    const z = (Math.log(x) - this.mu) / this.sigma;
    return Math.exp(-0.5 * z * z) / (x * this.sigma * SQRT_TWO_PI);
  }

  quantile(p: number): number {
    return Math.exp(this.mu + this.sigma * standardNormalQuantile(p));
  }

  sampleQuantile(p: number): number {
    return Math.exp(this.mu + this.sigma * standardNormalQuantile(p));
  }
}

const tableCache = new Map<string, Float64Array>();

export function betaTable(alpha: number, beta: number): Float64Array {
  const key = `${alpha}|${beta}`;
  const cached = tableCache.get(key);
  if (cached) return cached;
  const table = new Float64Array(TABLE_INTERVALS + 1);
  for (let i = 0; i <= TABLE_INTERVALS; i++) {
    table[i] = Math.log(betaQuantile(normalCdf(-TABLE_Z_LIMIT + i * TABLE_STEP, 0, 1), alpha, beta));
  }
  if (tableCache.size >= TABLE_CACHE_SIZE) tableCache.delete(tableCache.keys().next().value as string);
  tableCache.set(key, table);
  return table;
}

export function betaTableSize(): number {
  return tableCache.size;
}

export function clearBetaTables(): void {
  tableCache.clear();
}

export class Beta implements Model {
  readonly kind: "beta" | "pert";
  readonly mean: number;
  readonly sd: number;
  private readonly span: number;
  private table: Float64Array | null = null;

  constructor(
    readonly alpha: number,
    readonly beta: number,
    readonly lower = 0,
    readonly upper = 1,
    kind: "beta" | "pert" = "beta",
  ) {
    this.kind = kind;
    this.span = upper - lower;
    const total = alpha + beta;
    this.mean = lower + (this.span * alpha) / total;
    this.sd = this.span * Math.sqrt((alpha * beta) / (total * total * (total + 1)));
  }

  cdf(x: number): number {
    return betaCdf((x - this.lower) / this.span, this.alpha, this.beta);
  }

  pdf(x: number): number {
    return betaPdf((x - this.lower) / this.span, this.alpha, this.beta) / this.span;
  }

  quantile(p: number): number {
    return this.lower + this.span * betaQuantile(p, this.alpha, this.beta);
  }

  sampleQuantile(p: number): number {
    const z = standardNormalQuantile(p);
    if (!(z > -TABLE_Z_LIMIT && z < TABLE_Z_LIMIT)) return this.quantile(p);
    const table = (this.table ??= betaTable(this.alpha, this.beta));
    const position = (z + TABLE_Z_LIMIT) / TABLE_STEP;
    const k = Math.floor(position);
    const low = table[k];
    if (low === -Infinity) return this.quantile(p);
    return this.lower + this.span * Math.exp(low + (position - k) * (table[k + 1] - low));
  }
}

export function pert(min: number, mode: number, max: number): Beta {
  const span = max - min;
  return new Beta(1 + (4 * (mode - min)) / span, 1 + (4 * (max - mode)) / span, min, max, "pert");
}

export class Triangular implements Model {
  readonly kind = "triangular";
  readonly lower: number;
  readonly upper: number;
  readonly mean: number;
  readonly sd: number;
  private readonly split: number;

  constructor(readonly min: number, readonly mode: number, readonly max: number) {
    this.lower = min;
    this.upper = max;
    this.mean = (min + mode + max) / 3;
    this.sd = Math.sqrt((min * min + mode * mode + max * max - min * mode - min * max - mode * max) / 18);
    this.split = (mode - min) / (max - min);
  }

  cdf(x: number): number {
    const { min, mode, max } = this;
    if (x <= min) return 0;
    if (x >= max) return 1;
    if (x <= mode) return ((x - min) * (x - min)) / ((max - min) * (mode - min));
    return 1 - ((max - x) * (max - x)) / ((max - min) * (max - mode));
  }

  pdf(x: number): number {
    const { min, mode, max } = this;
    if (x < min || x > max) return 0;
    if (x < mode) return (2 * (x - min)) / ((max - min) * (mode - min));
    if (x > mode) return (2 * (max - x)) / ((max - min) * (max - mode));
    return 2 / (max - min);
  }

  quantile(p: number): number {
    const { min, mode, max } = this;
    if (p < this.split) return min + Math.sqrt(p * (max - min) * (mode - min));
    return max - Math.sqrt((1 - p) * (max - min) * (max - mode));
  }

  sampleQuantile(p: number): number {
    return this.quantile(p);
  }
}

export class Uniform implements Model {
  readonly kind = "uniform";
  readonly lower: number;
  readonly upper: number;
  readonly mean: number;
  readonly sd: number;

  constructor(readonly min: number, readonly max: number) {
    this.lower = min;
    this.upper = max;
    this.mean = (min + max) / 2;
    this.sd = (max - min) / Math.sqrt(12);
  }

  cdf(x: number): number {
    if (x <= this.min) return 0;
    if (x >= this.max) return 1;
    return (x - this.min) / (this.max - this.min);
  }

  pdf(x: number): number {
    return x < this.min || x > this.max ? 0 : 1 / (this.max - this.min);
  }

  quantile(p: number): number {
    return this.min + p * (this.max - this.min);
  }

  sampleQuantile(p: number): number {
    return this.min + p * (this.max - this.min);
  }
}

export class Truncated {
  readonly lower: number;
  readonly upper: number;
  readonly from: number;
  readonly to: number;

  constructor(readonly model: Model, lower: number, upper: number) {
    this.lower = Math.max(lower, model.lower);
    this.upper = Math.min(upper, model.upper);
    this.from = this.lower > model.lower ? model.cdf(this.lower) : 0;
    this.to = this.upper < model.upper ? model.cdf(this.upper) : 1;
  }

  get retained(): number {
    return this.to - this.from;
  }

  get excluded(): number {
    return 1 - this.retained;
  }

  quantile(u: number): number {
    return this.model.quantile(this.from + u * this.retained);
  }

  sampleQuantile(u: number): number {
    return this.model.sampleQuantile(this.from + u * this.retained);
  }

  cdf(x: number): number {
    if (x <= this.lower) return 0;
    if (x >= this.upper) return 1;
    return (this.model.cdf(x) - this.from) / this.retained;
  }

  pdf(x: number): number {
    if (x < this.lower || x > this.upper) return 0;
    return this.model.pdf(x) / this.retained;
  }

  percentiles(): { p90: number; p50: number; p10: number } {
    return { p90: this.quantile(0.1), p50: this.quantile(0.5), p10: this.quantile(0.9) };
  }

  sample(u: Float64Array): Float64Array {
    const out = new Float64Array(u.length);
    for (let i = 0; i < u.length; i++) out[i] = this.sampleQuantile(u[i]);
    return out;
  }
}

export type Support = { min: number; max: number };

export type FitResult = { ok: true; model: Model; median: number } | { ok: false; reason: string };

const REPRODUCE_TOLERANCE = 1e-9;

function reproduces(model: Model, p90: number, p10: number): boolean {
  const close = (a: number, b: number) => Math.abs(a - b) <= REPRODUCE_TOLERANCE * Math.max(Math.abs(b), 1e-300);
  return close(model.quantile(0.1), p90) && close(model.quantile(0.9), p10);
}

export function solveBeta(q10: number, q90: number): { alpha: number; beta: number } | null {
  const centre = (q10 + q90) / 2;
  const spread = (q90 - q10) / (2 * Z90);
  let concentration = (centre * (1 - centre)) / (spread * spread) - 1;
  if (!(concentration > 0)) concentration = 1;
  let logA = Math.log(Math.max(centre * concentration, 1e-3));
  let logB = Math.log(Math.max((1 - centre) * concentration, 1e-3));

  const residual = (la: number, lb: number): [number, number] => {
    const a = Math.exp(la);
    const b = Math.exp(lb);
    return [betaQuantile(0.1, a, b) / q10 - 1, betaQuantile(0.9, a, b) / q90 - 1];
  };
  const size = (r: [number, number]) => Math.hypot(r[0], r[1]);

  let r = residual(logA, logB);
  let norm = size(r);
  const h = 1e-7;
  for (let iteration = 0; iteration < 100 && norm > 1e-14; iteration++) {
    const ra = residual(logA + h, logB);
    const rb = residual(logA, logB + h);
    const j00 = (ra[0] - r[0]) / h;
    const j01 = (rb[0] - r[0]) / h;
    const j10 = (ra[1] - r[1]) / h;
    const j11 = (rb[1] - r[1]) / h;
    const det = j00 * j11 - j01 * j10;
    if (!Number.isFinite(det) || det === 0) break;
    const stepA = (r[0] * j11 - r[1] * j01) / det;
    const stepB = (j00 * r[1] - j10 * r[0]) / det;
    let scale = 1;
    let improved = false;
    for (let halving = 0; halving < 40; halving++) {
      const nextA = logA - scale * stepA;
      const nextB = logB - scale * stepB;
      const nextR = residual(nextA, nextB);
      const nextNorm = size(nextR);
      if (nextNorm < norm) {
        logA = nextA;
        logB = nextB;
        r = nextR;
        norm = nextNorm;
        improved = true;
        break;
      }
      scale /= 2;
    }
    if (!improved) break;
  }
  return norm < 1e-11 ? { alpha: Math.exp(logA), beta: Math.exp(logB) } : null;
}

export function fit(dist: Distribution, support: Support): FitResult {
  switch (dist.type) {
    case "fixed":
      return { ok: true, model: new Fixed(dist.value), median: dist.value };
    case "uniform": {
      const model = new Uniform(dist.min, dist.max);
      return { ok: true, model, median: model.quantile(0.5) };
    }
    case "triangular": {
      const model = new Triangular(dist.min, dist.mode, dist.max);
      return { ok: true, model, median: model.quantile(0.5) };
    }
    case "pert": {
      const model = pert(dist.min, dist.mode, dist.max);
      return { ok: true, model, median: model.quantile(0.5) };
    }
    case "normal": {
      const model =
        "mean" in dist
          ? new Normal(dist.mean, dist.sd)
          : new Normal((dist.p90 + dist.p10) / 2, (dist.p10 - dist.p90) / (2 * Z90));
      return { ok: true, model, median: model.mu };
    }
    case "lognormal": {
      if ("mean" in dist) {
        if (!(dist.mean > 0)) return { ok: false, reason: "lognormal-needs-positive" };
        const variance = Math.log1p((dist.sd / dist.mean) ** 2);
        const model = new LogNormal(Math.log(dist.mean) - variance / 2, Math.sqrt(variance));
        return { ok: true, model, median: Math.exp(model.mu) };
      }
      if (!(dist.p90 > 0)) return { ok: false, reason: "lognormal-needs-positive" };
      const mu = (Math.log(dist.p90) + Math.log(dist.p10)) / 2;
      const model = new LogNormal(mu, (Math.log(dist.p10) - Math.log(dist.p90)) / (2 * Z90));
      return { ok: true, model, median: Math.exp(mu) };
    }
    case "beta": {
      if (!Number.isFinite(support.min) || !Number.isFinite(support.max)) return { ok: false, reason: "beta-needs-range" };
      const span = support.max - support.min;
      if ("mean" in dist) {
        const m = (dist.mean - support.min) / span;
        const s = dist.sd / span;
        const concentration = (m * (1 - m)) / (s * s) - 1;
        if (!(concentration > 0)) return { ok: false, reason: "beta-sd-too-large" };
        const model = new Beta(m * concentration, (1 - m) * concentration, support.min, support.max);
        return { ok: true, model, median: model.quantile(0.5) };
      }
      const q10 = (dist.p90 - support.min) / span;
      const q90 = (dist.p10 - support.min) / span;
      if (!(q10 > 0 && q90 < 1)) return { ok: false, reason: "beta-needs-interior" };
      const solved = solveBeta(q10, q90);
      if (!solved) return { ok: false, reason: "beta-no-solution" };
      const model = new Beta(solved.alpha, solved.beta, support.min, support.max);
      if (!reproduces(model, dist.p90, dist.p10)) return { ok: false, reason: "beta-no-solution" };
      return { ok: true, model, median: model.quantile(0.5) };
    }
  }
}

export function densityCurve(distribution: Truncated, points = 121): { x: Float64Array; y: Float64Array } {
  const start = distribution.quantile(0.0005);
  const end = distribution.quantile(0.9995);
  const x = new Float64Array(points);
  const y = new Float64Array(points);
  for (let i = 0; i < points; i++) {
    x[i] = start + ((end - start) * i) / (points - 1);
    y[i] = distribution.pdf(x[i]);
  }
  return { x, y };
}
