import { describe, expect, it } from "vitest";
import { countText, fieldText, parseNumber, roundTo, signed } from "../src/lib/number";

describe("reading typed numbers", () => {
  it("accepts plain, grouped, signed and exponent forms", () => {
    expect(parseNumber("10.61")).toBe(10.61);
    expect(parseNumber(" 200,000 ")).toBe(200_000);
    expect(parseNumber("1 000 000")).toBe(1_000_000);
    expect(parseNumber("−0.5")).toBe(-0.5);
    expect(parseNumber("-.25")).toBe(-0.25);
    expect(parseNumber("+3")).toBe(3);
    expect(parseNumber("1.5e3")).toBe(1500);
    expect(parseNumber("1.")).toBe(1);
  });

  it("refuses anything that is not a whole number", () => {
    for (const text of ["", " ", "abc", "1.2.3", "12a", "--1", "e5", ".", "1e", "Infinity", "NaN", "0x10"]) {
      expect(parseNumber(text), text).toBeNull();
    }
  });
});

describe("showing numbers in fields", () => {
  it("keeps up to six significant figures without trailing zeros", () => {
    expect(fieldText(10.61)).toBe("10.61");
    expect(fieldText(2621.784293)).toBe("2621.78");
    expect(fieldText(28.6)).toBe("28.6");
    expect(fieldText(0)).toBe("0");
    expect(fieldText(-0.5)).toBe("−0.5");
    expect(fieldText(NaN)).toBe("");
    expect(fieldText(undefined)).toBe("");
  });

  it("reads back what it shows", () => {
    for (const value of [10.61, 0.183, 1.1, 2621.78, -0.3]) expect(parseNumber(fieldText(value))).toBe(value);
  });

  it("groups counts, signs correlations and rounds to significant figures", () => {
    expect(countText(200_000)).toBe("200,000");
    expect(countText(NaN)).toBe("");
    expect(signed(-0.5)).toBe("−0.50");
    expect(signed(0.4)).toBe("+0.40");
    expect(signed(0)).toBe("0.00");
    expect(roundTo(0.830828, 3)).toBe(0.831);
    expect(roundTo(0, 3)).toBe(0);
  });
});
