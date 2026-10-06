import { describe, expect, it } from "vitest";
import {
  canCoexist,
  cholesky,
  conflictingPair,
  correlationMatrix,
  imanConover,
  involvedKeys,
  invertLower,
  spearmanToNormal,
  targetMatrix,
  vanDerWaerden,
} from "../src/correlation";
import { Beta, LogNormal, Truncated } from "../src/distributions";
import { stream } from "../src/rng";
import { latinHypercube, monteCarlo } from "../src/sampling";
import { rankPositions, sorted, spearman } from "../src/statistics";
import { ALL_KEYS, type Correlation } from "../src/types";

const demoPairs: Correlation[] = [
  { a: "porosity", b: "sw", spearman: -0.5 },
  { a: "ntg", b: "porosity", spearman: 0.4 },
  { a: "ntg", b: "sw", spearman: -0.3 },
];

describe("matrix validation", () => {
  it("converts rank targets to normal-score targets by 2 sin(πρ/6)", () => {
    expect(spearmanToNormal(0)).toBe(0);
    expect(spearmanToNormal(1)).toBeCloseTo(1, 15);
    expect(spearmanToNormal(-0.5)).toBeCloseTo(-0.5176380902050415, 15);
  });

  it("finds the inputs that take part, in canonical order", () => {
    expect(involvedKeys(ALL_KEYS, demoPairs)).toEqual(["ntg", "porosity", "sw"]);
    expect(involvedKeys(ALL_KEYS, [])).toEqual([]);
  });

  it("accepts the demo correlations", () => {
    const keys = involvedKeys(ALL_KEYS, demoPairs);
    expect(canCoexist(keys, demoPairs)).toBe(true);
    expect(conflictingPair(keys, demoPairs)).toBeNull();
  });

  it("rejects correlations that cannot coexist and names the pair to change", () => {
    const pairs: Correlation[] = [
      { a: "ntg", b: "porosity", spearman: 0.9 },
      { a: "porosity", b: "sw", spearman: 0.9 },
      { a: "ntg", b: "sw", spearman: -0.9 },
    ];
    const keys = involvedKeys(ALL_KEYS, pairs);
    expect(canCoexist(keys, pairs)).toBe(false);
    expect(conflictingPair(keys, pairs)).toEqual(pairs[0]);
  });

  it("names the pair whose removal restores a valid matrix", () => {
    const pairs: Correlation[] = [
      { a: "ntg", b: "porosity", spearman: 0.95 },
      { a: "porosity", b: "sw", spearman: 0.95 },
      { a: "ntg", b: "sw", spearman: -0.2 },
      { a: "area", b: "grossThickness", spearman: 0.3 },
    ];
    const keys = involvedKeys(ALL_KEYS, pairs);
    const pair = conflictingPair(keys, pairs);
    expect(pair).not.toBeNull();
    expect(canCoexist(keys, pairs.filter((other) => other !== pair))).toBe(true);
  });

  it("factors and inverts a lower-triangular matrix", () => {
    const keys = involvedKeys(ALL_KEYS, demoPairs);
    const matrix = targetMatrix(keys, demoPairs);
    const lower = cholesky(matrix, 3)!;
    const inverse = invertLower(lower, 3);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let product = 0;
        for (let m = 0; m < 3; m++) product += lower[i * 3 + m] * inverse[m * 3 + j];
        expect(product).toBeCloseTo(i === j ? 1 : 0, 14);
      }
    }
  });

  it("measures the correlation matrix of columns", () => {
    const a = Float64Array.from([1, 2, 3, 4]);
    const b = Float64Array.from([2, 4, 6, 8]);
    const c = Float64Array.from([4, 3, 2, 1]);
    const matrix = correlationMatrix([a, b, c]);
    expect(Array.from(matrix).map((value) => Math.round(value * 1e12) / 1e12)).toEqual([1, 1, -1, 1, 1, -1, -1, -1, 1]);
  });

  it("gives symmetric van der Waerden scores", () => {
    const scores = vanDerWaerden(999);
    expect(scores[499]).toBeCloseTo(0, 14);
    expect(scores[0]).toBeCloseTo(-scores[998], 12);
  });
});

describe("Iman–Conover reordering", () => {
  const n = 100_000;
  const make = (sampling: "lhs" | "mc") => {
    const draw = sampling === "lhs" ? latinHypercube : monteCarlo;
    return [
      new Truncated(new Beta(14.070071761534402, 7.570526353175073), 0, 1).sample(draw(stream(3, "ntg"), n)),
      new Truncated(new Beta(28.862290139237608, 96.58872801301392), 0, 1).sample(draw(stream(3, "porosity"), n)),
      new Truncated(new Beta(7.648108993103727, 14.180547759831565), 0, 1).sample(draw(stream(3, "sw"), n)),
    ];
  };
  const keys = involvedKeys(ALL_KEYS, demoPairs);
  const target = targetMatrix(keys, demoPairs);

  it.each(["lhs", "mc"] as const)("hits every rank target within 0.01 at 100,000 runs (%s)", (sampling) => {
    const {
      columns: [ntg, porosity, sw],
    } = imanConover(make(sampling), target, stream(3, "correlation"));
    expect(Math.abs(spearman(porosity, sw) + 0.5)).toBeLessThan(0.01);
    expect(Math.abs(spearman(ntg, porosity) - 0.4)).toBeLessThan(0.01);
    expect(Math.abs(spearman(ntg, sw) + 0.3)).toBeLessThan(0.01);
  });

  it("leaves every input's values unchanged as a set", () => {
    const columns = make("lhs");
    const reordered = imanConover(columns, target, stream(3, "correlation"));
    columns.forEach((column, j) => expect(sorted(reordered.columns[j])).toEqual(sorted(column)));
  });

  it("returns the ranks of every reordered column", () => {
    const reordered = imanConover(make("lhs"), target, stream(3, "correlation"));
    reordered.columns.forEach((column, j) => expect(reordered.ranks[j]).toEqual(rankPositions(column)));
  });

  it("is reproducible from the same stream", () => {
    const columns = make("mc");
    const a = imanConover(columns, target, stream(9, "correlation"));
    const b = imanConover(columns, target, stream(9, "correlation"));
    a.columns.forEach((column, j) => expect(column).toEqual(b.columns[j]));
  });

  it("keeps the exact correlation of a lognormal pair with a strong target", () => {
    const m = 20_000;
    const model = new LogNormal(0, 0.3);
    const a = latinHypercube(stream(1, "a"), m).map((u) => model.sampleQuantile(u));
    const b = latinHypercube(stream(1, "b"), m).map((u) => model.sampleQuantile(u));
    const strong = targetMatrix(["area", "grossThickness"], [{ a: "area", b: "grossThickness", spearman: 0.9 }]);
    const {
      columns: [ra, rb],
    } = imanConover([a, b], strong, stream(1, "correlation"));
    expect(Math.abs(spearman(ra, rb) - 0.9)).toBeLessThan(0.01);
  });

  it("refuses a target that is not positive definite", () => {
    const bad = targetMatrix(["ntg", "porosity"], [{ a: "ntg", b: "porosity", spearman: 1 }]);
    expect(() => imanConover(make("mc").slice(0, 2), bad, stream(1, "correlation"))).toThrow(
      "Iman–Conover needs positive definite matrices.",
    );
  });
});
