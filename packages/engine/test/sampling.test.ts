import { describe, expect, it } from "vitest";
import { stream } from "../src/rng";
import { latinHypercube, monteCarlo, permutation, uniforms } from "../src/sampling";

function slicesHit(u: Float64Array): number {
  const n = u.length;
  const hit = new Uint8Array(n);
  for (const value of u) hit[Math.floor(value * n)] = 1;
  return hit.reduce((total, flag) => total + flag, 0);
}

describe("Latin Hypercube", () => {
  it.each([1_000, 10_000, 100_000])("puts exactly one sample in each of %d equal-probability slices", (n) => {
    for (const name of ["area", "ntg", "boi"]) {
      const u = latinHypercube(stream(7, name), n);
      expect(u).toHaveLength(n);
      expect(slicesHit(u)).toBe(n);
    }
  });

  it("orders the slices independently for each input", () => {
    const a = latinHypercube(stream(7, "area"), 1000);
    const b = latinHypercube(stream(7, "ntg"), 1000);
    let sameSlice = 0;
    for (let i = 0; i < 1000; i++) if (Math.floor(a[i] * 1000) === Math.floor(b[i] * 1000)) sameSlice++;
    expect(sameSlice).toBeLessThan(10);
  });
});

describe("Monte Carlo", () => {
  it("draws uniforms strictly inside 0 to 1", () => {
    const u = monteCarlo(stream(9, "area"), 100_000);
    expect(u.reduce((low, value) => Math.min(low, value), 1)).toBeGreaterThan(0);
    expect(u.reduce((high, value) => Math.max(high, value), 0)).toBeLessThan(1);
  });

  it("does not stratify", () => {
    const n = 10_000;
    expect(slicesHit(monteCarlo(stream(9, "area"), n))).toBeLessThan(n * 0.7);
  });
});

describe("permutation", () => {
  it("holds every index exactly once", () => {
    const order = permutation(stream(1, "order"), 5000);
    const seen = new Uint8Array(5000);
    for (const index of order) seen[index]++;
    expect(seen.every((count) => count === 1)).toBe(true);
  });

  it("handles a single element", () => {
    expect(Array.from(permutation(stream(1, "order"), 1))).toEqual([0]);
  });
});

describe("uniforms", () => {
  it("chooses the method from the sampling setting", () => {
    expect(uniforms(stream(5, "x"), 100, "lhs")).toEqual(latinHypercube(stream(5, "x"), 100));
    expect(uniforms(stream(5, "x"), 100, "mc")).toEqual(monteCarlo(stream(5, "x"), 100));
  });
});
