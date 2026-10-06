import type { Xoshiro128StarStar } from "./rng";
import type { Sampling } from "./types";

export function permutation(rng: Xoshiro128StarStar, n: number): Uint32Array {
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = rng.nextIndex(i + 1);
    const held = order[i];
    order[i] = order[j];
    order[j] = held;
  }
  return order;
}

export function monteCarlo(rng: Xoshiro128StarStar, n: number): Float64Array {
  const u = new Float64Array(n);
  for (let i = 0; i < n; i++) u[i] = rng.nextDouble();
  return u;
}

export function latinHypercube(rng: Xoshiro128StarStar, n: number): Float64Array {
  const slices = permutation(rng, n);
  const u = new Float64Array(n);
  for (let i = 0; i < n; i++) u[i] = (slices[i] + rng.nextDouble()) / n;
  return u;
}

export function uniforms(rng: Xoshiro128StarStar, n: number, sampling: Sampling): Float64Array {
  return sampling === "lhs" ? latinHypercube(rng, n) : monteCarlo(rng, n);
}
