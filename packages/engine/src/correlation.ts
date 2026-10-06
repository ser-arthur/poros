import { standardNormalQuantile } from "./normal";
import type { Xoshiro128StarStar } from "./rng";
import { permutation } from "./sampling";
import { argsort } from "./order";
import { ranksFromOrder } from "./statistics";
import type { CorrelatableKey, Correlation } from "./types";

const PIVOT_FLOOR = 1e-10;

export function spearmanToNormal(rho: number): number {
  return 2 * Math.sin((Math.PI * rho) / 6);
}

export function cholesky(matrix: Float64Array, k: number): Float64Array | null {
  const lower = new Float64Array(k * k);
  for (let i = 0; i < k; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = matrix[i * k + j];
      for (let m = 0; m < j; m++) sum -= lower[i * k + m] * lower[j * k + m];
      if (i === j) {
        if (!(sum > PIVOT_FLOOR)) return null;
        lower[i * k + i] = Math.sqrt(sum);
      } else {
        lower[i * k + j] = sum / lower[j * k + j];
      }
    }
  }
  return lower;
}

export function invertLower(lower: Float64Array, k: number): Float64Array {
  const inverse = new Float64Array(k * k);
  for (let column = 0; column < k; column++) {
    for (let i = column; i < k; i++) {
      let sum = i === column ? 1 : 0;
      for (let m = column; m < i; m++) sum -= lower[i * k + m] * inverse[m * k + column];
      inverse[i * k + column] = sum / lower[i * k + i];
    }
  }
  return inverse;
}

export function targetMatrix(keys: readonly CorrelatableKey[], pairs: readonly Correlation[]): Float64Array {
  const k = keys.length;
  const matrix = new Float64Array(k * k);
  for (let i = 0; i < k; i++) matrix[i * k + i] = 1;
  for (const pair of pairs) {
    const i = keys.indexOf(pair.a);
    const j = keys.indexOf(pair.b);
    const value = spearmanToNormal(pair.spearman);
    matrix[i * k + j] = value;
    matrix[j * k + i] = value;
  }
  return matrix;
}

export function involvedKeys(order: readonly CorrelatableKey[], pairs: readonly Correlation[]): CorrelatableKey[] {
  const used = new Set<CorrelatableKey>();
  for (const pair of pairs) {
    used.add(pair.a);
    used.add(pair.b);
  }
  return order.filter((key) => used.has(key));
}

export function canCoexist(keys: readonly CorrelatableKey[], pairs: readonly Correlation[]): boolean {
  return cholesky(targetMatrix(keys, pairs), keys.length) !== null;
}

export function conflictingPair(keys: readonly CorrelatableKey[], pairs: readonly Correlation[]): Correlation | null {
  if (canCoexist(keys, pairs)) return null;
  const bySize = [...pairs].sort((a, b) => Math.abs(b.spearman) - Math.abs(a.spearman));
  const fixes = bySize.filter((pair) => canCoexist(keys, pairs.filter((other) => other !== pair)));
  return fixes[0] ?? bySize[0];
}

export function correlationMatrix(columns: readonly Float64Array[]): Float64Array {
  const k = columns.length;
  const n = columns[0].length;
  const centred = columns.map((column) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += column[i];
    const centre = sum / n;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = column[i] - centre;
    return out;
  });
  const matrix = new Float64Array(k * k);
  for (let a = 0; a < k; a++) {
    for (let b = a; b < k; b++) {
      let sum = 0;
      const x = centred[a];
      const y = centred[b];
      for (let i = 0; i < n; i++) sum += x[i] * y[i];
      matrix[a * k + b] = sum;
      matrix[b * k + a] = sum;
    }
  }
  const scale = Array.from({ length: k }, (_, i) => Math.sqrt(matrix[i * k + i]));
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) matrix[a * k + b] /= scale[a] * scale[b];
  return matrix;
}

export function vanDerWaerden(n: number): Float64Array {
  const scores = new Float64Array(n);
  for (let i = 0; i < n; i++) scores[i] = standardNormalQuantile((i + 1) / (n + 1));
  return scores;
}

export type Reordered = { columns: Float64Array[]; ranks: Float64Array[] };

export function imanConover(columns: readonly Float64Array[], target: Float64Array, rng: Xoshiro128StarStar): Reordered {
  const k = columns.length;
  const n = columns[0].length;
  const base = vanDerWaerden(n);
  const scores = columns.map(() => {
    const order = permutation(rng, n);
    const column = new Float64Array(n);
    for (let i = 0; i < n; i++) column[i] = base[order[i]];
    return column;
  });
  const sampleFactor = cholesky(correlationMatrix(scores), k);
  const targetFactor = cholesky(target, k);
  if (!sampleFactor || !targetFactor) throw new Error("Iman–Conover needs positive definite matrices.");
  const inverse = invertLower(sampleFactor, k);
  const mixing = new Float64Array(k * k);
  for (let l = 0; l < k; l++) {
    for (let j = 0; j < k; j++) {
      let sum = 0;
      for (let m = 0; m < k; m++) sum += inverse[m * k + l] * targetFactor[j * k + m];
      mixing[l * k + j] = sum;
    }
  }
  const reordered: Float64Array[] = [];
  const ranks: Float64Array[] = [];
  columns.forEach((column, j) => {
    const mixed = new Float64Array(n);
    for (let l = 0; l < k; l++) {
      const weight = mixing[l * k + j];
      if (weight === 0) continue;
      const score = scores[l];
      for (let i = 0; i < n; i++) mixed[i] += weight * score[i];
    }
    const placement = argsort(mixed);
    const order = argsort(column);
    const out = new Float64Array(n);
    for (let r = 0; r < n; r++) out[placement[r]] = column[order[r]];
    reordered.push(out);
    ranks.push(ranksFromOrder(placement, out));
  });
  return { columns: reordered, ranks };
}
