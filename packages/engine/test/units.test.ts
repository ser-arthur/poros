import { describe, expect, it } from "vitest";
import {
  ACRES_PER_SQUARE_KILOMETRE,
  BARREL_IN_CUBIC_METRES,
  BARRELS_PER_ACRE_FOOT,
  BARRELS_PER_CUBIC_METRE,
  INPUT_DIMENSION,
  PRESETS,
  UNITS,
  apiGravity,
  convert,
  defaultUnitFor,
  formatNumber,
  formatPercent,
  formatQuantity,
  fromSI,
  isMassUnit,
  isUnitId,
  limitsIn,
  outputUnitFor,
  toSI,
  unitsOf,
} from "../src/units";
import { ALL_KEYS, type Dimension, type UnitId } from "../src/types";

const relative = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe("exact constants", () => {
  it("derives the barrel from 42 US gallons", () => {
    expect(BARREL_IN_CUBIC_METRES).toBe(0.158987294928);
  });

  it("reproduces the published derived constants", () => {
    expect(BARRELS_PER_CUBIC_METRE.toFixed(6)).toBe("6.289811");
    expect(BARRELS_PER_ACRE_FOOT.toFixed(3)).toBe("7758.367");
    expect(ACRES_PER_SQUARE_KILOMETRE.toFixed(3)).toBe("247.105");
  });

  it("gives 1 acre-ft as 7,758.367 bbl through the conversion functions", () => {
    const cubicMetres = toSI(1, "acre") * toSI(1, "ft");
    expect(fromSI(cubicMetres, "bbl").toFixed(3)).toBe("7758.367");
  });

  it("gives 1 km² as 247.105 acres and 1 m³ as 6.289811 bbl", () => {
    expect(convert(1, "km2", "acre").toFixed(3)).toBe("247.105");
    expect(convert(1, "Sm3", "bbl").toFixed(6)).toBe("6.289811");
  });
});

describe("conversions", () => {
  const dimensions: Dimension[] = ["area", "length", "fraction", "fvf", "density", "volume", "mass"];
  const values = [1e-6, 0.37, 1, 14.55, 7758.367, 1e9];

  it("round-trips every conversion pair to 1e-12", () => {
    let pairs = 0;
    for (const dimension of dimensions) {
      const ids = unitsOf(dimension).map((u) => u.id);
      for (const from of ids) {
        for (const to of ids) {
          for (const value of values) {
            const back = convert(convert(value, from, to), to, from);
            expect(relative(back, value)).toBeLessThanOrEqual(1e-12);
          }
          pairs++;
        }
      }
    }
    expect(pairs).toBe(6 * 6 + 2 * 2 + 2 * 2 + 2 * 2 + 3 * 3 + 14 * 14 + 3 * 3);
  });

  it("refuses to convert between dimensions", () => {
    expect(() => convert(1, "km2", "m")).toThrow("Cannot convert km² (area) to m (length).");
  });

  it("treats rb/STB and rm³/Sm³ as the same number", () => {
    expect(convert(1.1, "rb/STB", "rm3/Sm3")).toBe(1.1);
  });

  it("converts specific gravity using water at 60 °F", () => {
    expect(toSI(0.85, "sg")).toBeCloseTo(849.1636, 4);
    expect(convert(0.85, "t/m3", "kg/m3")).toBe(850);
  });

  it("recognises unit identifiers", () => {
    expect(isUnitId("MMSTB")).toBe(true);
    expect(isUnitId("MSm3")).toBe(false);
    expect(isUnitId(3)).toBe(false);
  });

  it("labels every unit and names it in full", () => {
    for (const unit of Object.values(UNITS)) {
      expect(unit.label.length).toBeGreaterThan(0);
      expect(unit.name.length).toBeGreaterThan(unit.label.length - 1);
    }
    expect(UNITS.MMSTB.name).toBe("million stock-tank barrels");
    expect(UNITS.Mt.name).toBe("million tonnes");
    expect(UNITS.e6m3.label).toBe("10⁶ m³");
  });
});

describe("limits and presets", () => {
  it("expresses physical limits in the entered unit", () => {
    expect(limitsIn("porosity", "percent")).toMatchObject({ min: 0, max: 100 });
    expect(limitsIn("boi", "rb/STB")).toMatchObject({ min: 1, max: Infinity });
    expect(limitsIn("density", "t/m3")).toMatchObject({ min: 0, max: Infinity, minIncluded: false });
  });

  it("gives every preset a unit of the right dimension for every input", () => {
    let checked = 0;
    for (const preset of Object.values(PRESETS)) {
      for (const key of ALL_KEYS) {
        const unit = defaultUnitFor(key, preset.id);
        expect(UNITS[unit].dimension).toBe(INPUT_DIMENSION[key]);
        checked++;
      }
      expect(UNITS[preset.volume].dimension).toBe("volume");
      expect(UNITS[preset.mass].dimension).toBe("mass");
    }
    expect(checked).toBe(5 * 7);
  });

  it("uses the preset volume unless an output unit is chosen", () => {
    expect(outputUnitFor("norway")).toBe("e6Sm3");
    expect(outputUnitFor("canada")).toBe("e6m3");
    expect(outputUnitFor("uk", "Mt")).toBe("Mt");
    expect(isMassUnit("Mt")).toBe(true);
    expect(isMassUnit("MMSTB")).toBe(false);
  });

  it("states standard conditions for every preset", () => {
    expect(PRESETS.norway.standardConditions).toBe("15 °C and 101.325 kPa");
    expect(PRESETS.us.standardConditions).toBe("60 °F and 14.696 psia");
  });
});

describe("display formatting", () => {
  const cases: [number, string][] = [
    [19.95, "20.0"],
    [9.995, "10.0"],
    [9.96, "9.96"],
    [10, "10.0"],
    [105.0275, "105.0"],
    [196.94, "196.9"],
    [347.502, "347.5"],
    [999.95, "1,000.0"],
    [12_345.67, "12,345.7"],
    [999_999.96, "1,000,000"],
    [1_234_567, "1,234,567"],
    [2, "2.00"],
    [3.3071, "3.31"],
    [0.00123456, "0.00123"],
    [-0.5, "−0.500"],
    [-25.64, "−25.6"],
  ];

  it.each(cases)("shows %d as %s", (value, shown) => {
    expect(formatNumber(value)).toBe(shown);
  });

  it("differs from toPrecision where toPrecision rounds the binary value", () => {
    expect((19.95).toPrecision(3)).toBe("19.9");
    expect(formatNumber(19.95)).toBe("20.0");
  });

  it("shows zero, negative zero and non-finite values plainly", () => {
    expect(formatNumber(0)).toBe("0.00");
    expect(formatNumber(-0)).toBe("0.00");
    expect(formatNumber(Infinity)).toBe("∞");
    expect(formatNumber(-Infinity)).toBe("−∞");
    expect(formatNumber(Number.NaN)).toBe("not a number");
  });

  it("shows percentages to one decimal place, and two significant figures below 1%", () => {
    expect(formatPercent(0.294)).toBe("29.4%");
    expect(formatPercent(0.047)).toBe("4.7%");
    expect(formatPercent(0.01)).toBe("1.0%");
    expect(formatPercent(0.0069)).toBe("0.69%");
    expect(formatPercent(0.00103)).toBe("0.10%");
    expect(formatPercent(-0.256)).toBe("−25.6%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(Number.NaN)).toBe("not a number");
    expect(formatPercent(Infinity)).toBe("∞");
  });

  it("puts the unit label beside every quantity", () => {
    expect(formatQuantity(19.95, "km2")).toBe("20.0 km²");
    expect(formatQuantity(196.94, "MMSTB")).toBe("196.9 MMSTB");
    expect(formatQuantity(0.229, "fraction")).toBe("0.229");
    expect(formatQuantity(22.9, "percent")).toBe("22.9%");
    expect(formatQuantity(3.81, "Mt")).toBe("3.81 Mt");
  });
});

describe("API gravity", () => {
  it("shows 0.85 t/m³ as about 35 °API", () => {
    expect(Math.round(apiGravity(850))).toBe(35);
  });

  it("matches SG = 141.5 / (131.5 + °API)", () => {
    for (const api of [14, 22, 35, 71]) {
      const sg = 141.5 / (131.5 + api);
      expect(apiGravity(toSI(sg, "sg"))).toBeCloseTo(api, 10);
    }
  });

  it("gives the warning range 0.70 to 1.05 t/m³ as about 70 to 3 °API", () => {
    expect(Math.round(apiGravity(700))).toBe(70);
    expect(Math.round(apiGravity(1050))).toBe(3);
  });
});

const ids: UnitId[] = Object.keys(UNITS) as UnitId[];
describe("unit table", () => {
  it("holds 32 units", () => {
    expect(ids).toHaveLength(32);
  });
});
