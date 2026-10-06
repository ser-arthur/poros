import { describe, expect, it } from "vitest";
import { inOutputUnit, outputAt, standardVolume, standardVolumeAt } from "../src/model";
import { BARRELS_PER_CUBIC_METRE } from "../src/units";

const HAND = (15e6 * 25 * 0.65 * 0.23 * (1 - 0.35)) / 1.1;

describe("the STOIIP formula", () => {
  it("equals the hand calculation for fixed inputs", () => {
    const fill = (value: number) => new Float64Array(3).fill(value);
    const standard = standardVolume({
      area: fill(15e6),
      grossThickness: fill(25),
      ntg: fill(0.65),
      porosity: fill(0.23),
      sw: fill(0.35),
      boi: fill(1.1),
    });
    expect(Array.from(standard)).toEqual([HAND, HAND, HAND]);
    const mmstb = inOutputUnit(standard, "MMSTB");
    expect(mmstb[0]).toBeCloseTo(208.3678505511613, 10);
    expect(mmstb[0]).toBeCloseTo((HAND * BARRELS_PER_CUBIC_METRE) / 1e6, 12);
  });

  it("evaluates a single point the same way", () => {
    const point = { area: 15e6, grossThickness: 25, ntg: 0.65, porosity: 0.23, sw: 0.35, boi: 1.1 };
    expect(standardVolumeAt(point)).toBe(HAND);
    expect(outputAt(point, "e6Sm3")).toBeCloseTo(HAND / 1e6, 12);
  });

  it("multiplies by the stock-tank density for a mass unit", () => {
    const standard = Float64Array.from([HAND, 2 * HAND]);
    const density = Float64Array.from([850, 900]);
    const mt = inOutputUnit(standard, "Mt", density);
    expect(mt[0]).toBeCloseTo((HAND * 850) / 1e9, 12);
    expect(mt[1]).toBeCloseTo((2 * HAND * 900) / 1e9, 12);
    const point = { area: 15e6, grossThickness: 25, ntg: 0.65, porosity: 0.23, sw: 0.35, boi: 1.1 };
    expect(outputAt(point, "kt", 850)).toBeCloseTo((HAND * 850) / 1e6, 9);
  });

  it("refuses a mass unit without a density", () => {
    expect(() => inOutputUnit(Float64Array.from([1]), "Mt")).toThrow("Results in Mt need an oil density.");
    const point = { area: 1, grossThickness: 1, ntg: 1, porosity: 1, sw: 0, boi: 1 };
    expect(() => outputAt(point, "t")).toThrow("Results in t need an oil density.");
  });
});
