import { describe, expect, it } from "vitest";
import { Xoshiro128StarStar, fmix32, fnv1a32, splitmix32, stream, streamSeed } from "../src/rng";

describe("xoshiro128**", () => {
  it("matches the reference implementation's published output for state 1, 2, 3, 4", () => {
    const rng = new Xoshiro128StarStar(1, 2, 3, 4);
    const expected = [11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849, 3729100597, 4258142804];
    expect(expected.map(() => rng.nextUint32())).toEqual(expected);
  });

  it("replaces an all-zero state, which would only ever produce zeros", () => {
    const rng = new Xoshiro128StarStar(0, 0, 0, 0);
    const draws = Array.from({ length: 8 }, () => rng.nextUint32());
    expect(draws.some((value) => value !== 0)).toBe(true);
  });

  it("produces 53-bit uniforms strictly inside 0 to 1", () => {
    const rng = stream(1, "uniformity");
    let minimum = 1;
    let maximum = 0;
    let sum = 0;
    const n = 1_000_000;
    for (let i = 0; i < n; i++) {
      const u = rng.nextDouble();
      minimum = Math.min(minimum, u);
      maximum = Math.max(maximum, u);
      sum += u;
    }
    expect(minimum).toBeGreaterThan(0);
    expect(maximum).toBeLessThan(1);
    expect(Math.abs(sum / n - 0.5)).toBeLessThan(3.29 * Math.sqrt(1 / 12 / n));
  });

  it("draws indices inside the bound", () => {
    const rng = stream(2, "indices");
    for (const bound of [1, 2, 7, 1_000_000]) {
      for (let i = 0; i < 1000; i++) {
        const index = rng.nextIndex(bound);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(bound);
        expect(Number.isInteger(index)).toBe(true);
      }
    }
  });
});

describe("seeding", () => {
  it("pins splitmix32 and fmix32 to their known outputs", () => {
    const next = splitmix32(0);
    expect([next(), next(), next(), next()]).toEqual([1684164658, 3653269916, 2939563536, 2141751570]);
    expect(fmix32(1)).toBe(0x514e28b7);
    expect(fmix32(0)).toBe(0);
  });

  it("matches the published FNV-1a 32-bit vectors", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("foobar")).toBe(0xbf9cf968);
  });

  it("pins the first draws of the area stream for seed 3, so engine changes cannot shift results silently", () => {
    const rng = stream(3, "area");
    expect([rng.nextDouble(), rng.nextDouble(), rng.nextDouble()]).toEqual([
      0.35778081510192694, 0.3726536153505977, 0.7967549861678181,
    ]);
  });

  it("gives the same stream for the same seed and name", () => {
    const a = stream(42, "porosity");
    const b = stream(42, "porosity");
    for (let i = 0; i < 1000; i++) expect(a.nextUint32()).toBe(b.nextUint32());
  });

  it("gives every input its own stream", () => {
    const names = ["area", "grossThickness", "ntg", "porosity", "sw", "boi", "density", "correlation"];
    const seeds = new Set(names.map((name) => streamSeed(3, name)));
    expect(seeds.size).toBe(names.length);
    const first = names.map((name) => stream(3, name).nextUint32());
    expect(new Set(first).size).toBe(names.length);
  });

  it("gives different seeds different streams", () => {
    const seeds = new Set(Array.from({ length: 10_000 }, (_, seed) => streamSeed(seed, "area")));
    expect(seeds.size).toBe(10_000);
  });

  it("accepts the largest seed", () => {
    expect(streamSeed(4_294_967_295, "area")).toBe(streamSeed(-1, "area"));
  });
});
