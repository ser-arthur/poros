import type {
  CorrelatableKey,
  Dimension,
  InputUnit,
  MassUnit,
  OutputUnit,
  PresetId,
  UnitId,
  VolumeUnit,
} from "./types";

export const FOOT_IN_METRES = 0.3048;
export const ACRE_IN_SQUARE_FEET = 43_560;
export const US_GALLON_IN_CUBIC_METRES = 3.785411784e-3;
export const BARREL_IN_US_GALLONS = 42;
export const MILE_IN_FEET = 5_280;

export const SQUARE_FOOT_IN_SQUARE_METRES = FOOT_IN_METRES * FOOT_IN_METRES;
export const ACRE_IN_SQUARE_METRES = ACRE_IN_SQUARE_FEET * SQUARE_FOOT_IN_SQUARE_METRES;
export const BARREL_IN_CUBIC_METRES = BARREL_IN_US_GALLONS * US_GALLON_IN_CUBIC_METRES;
export const BARRELS_PER_CUBIC_METRE = 1 / BARREL_IN_CUBIC_METRES;
export const BARRELS_PER_ACRE_FOOT = (ACRE_IN_SQUARE_METRES * FOOT_IN_METRES) / BARREL_IN_CUBIC_METRES;
export const ACRES_PER_SQUARE_KILOMETRE = 1e6 / ACRE_IN_SQUARE_METRES;
export const WATER_DENSITY_60F = 999.016;

export type UnitDefinition = {
  id: UnitId;
  dimension: Dimension;
  label: string;
  name: string;
  toSI: number;
};

const define = (id: UnitId, dimension: Dimension, label: string, name: string, toSI: number): UnitDefinition => ({
  id,
  dimension,
  label,
  name,
  toSI,
});

const DEFINITIONS: readonly UnitDefinition[] = [
  define("m2", "area", "m²", "square metres", 1),
  define("km2", "area", "km²", "square kilometres", 1e6),
  define("ha", "area", "ha", "hectares", 1e4),
  define("acre", "area", "acres", "acres", ACRE_IN_SQUARE_METRES),
  define("ft2", "area", "ft²", "square feet", SQUARE_FOOT_IN_SQUARE_METRES),
  define("mi2", "area", "mi²", "square miles", (MILE_IN_FEET * FOOT_IN_METRES) ** 2),
  define("m", "length", "m", "metres", 1),
  define("ft", "length", "ft", "feet", FOOT_IN_METRES),
  define("fraction", "fraction", "fraction", "fraction from 0 to 1", 1),
  define("percent", "fraction", "%", "percent", 0.01),
  define("rm3/Sm3", "fvf", "rm³/Sm³", "reservoir cubic metres per standard cubic metre", 1),
  define("rb/STB", "fvf", "rb/STB", "reservoir barrels per stock-tank barrel", 1),
  define("kg/m3", "density", "kg/m³", "kilograms per cubic metre", 1),
  define("t/m3", "density", "t/m³", "tonnes per cubic metre", 1000),
  define("sg", "density", "SG", "specific gravity, water at 60 °F = 1", WATER_DENSITY_60F),
  define("Sm3", "volume", "Sm³", "standard cubic metres", 1),
  define("e3Sm3", "volume", "10³ Sm³", "thousand standard cubic metres", 1e3),
  define("e6Sm3", "volume", "million Sm³", "million standard cubic metres", 1e6),
  define("e9Sm3", "volume", "billion Sm³", "billion standard cubic metres", 1e9),
  define("m3", "volume", "m³", "cubic metres at standard conditions", 1),
  define("e3m3", "volume", "10³ m³", "thousand cubic metres at standard conditions", 1e3),
  define("e6m3", "volume", "10⁶ m³", "million cubic metres at standard conditions", 1e6),
  define("bbl", "volume", "bbl", "barrels", BARREL_IN_CUBIC_METRES),
  define("Mbbl", "volume", "Mbbl", "thousand barrels", 1e3 * BARREL_IN_CUBIC_METRES),
  define("MMbbl", "volume", "MMbbl", "million barrels", 1e6 * BARREL_IN_CUBIC_METRES),
  define("STB", "volume", "STB", "stock-tank barrels", BARREL_IN_CUBIC_METRES),
  define("MSTB", "volume", "MSTB", "thousand stock-tank barrels", 1e3 * BARREL_IN_CUBIC_METRES),
  define("MMSTB", "volume", "MMSTB", "million stock-tank barrels", 1e6 * BARREL_IN_CUBIC_METRES),
  define("BSTB", "volume", "billion STB", "billion stock-tank barrels", 1e9 * BARREL_IN_CUBIC_METRES),
  define("t", "mass", "t", "tonnes", 1e3),
  define("kt", "mass", "kt", "thousand tonnes", 1e6),
  define("Mt", "mass", "Mt", "million tonnes", 1e9),
];

export const UNITS: Readonly<Record<UnitId, UnitDefinition>> = Object.fromEntries(
  DEFINITIONS.map((definition) => [definition.id, definition]),
) as Record<UnitId, UnitDefinition>;

export function isUnitId(value: unknown): value is UnitId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(UNITS, value);
}

export function unitsOf(dimension: Dimension): UnitDefinition[] {
  return DEFINITIONS.filter((definition) => definition.dimension === dimension);
}

export function toSI(value: number, unit: UnitId): number {
  return value * UNITS[unit].toSI;
}

export function fromSI(value: number, unit: UnitId): number {
  return value / UNITS[unit].toSI;
}

export function convert(value: number, from: UnitId, to: UnitId): number {
  const source = UNITS[from];
  const target = UNITS[to];
  if (source.dimension !== target.dimension) {
    throw new Error(`Cannot convert ${source.label} (${source.dimension}) to ${target.label} (${target.dimension}).`);
  }
  return from === to ? value : (value * source.toSI) / target.toSI;
}

export const INPUT_DIMENSION: Readonly<Record<CorrelatableKey, Dimension>> = {
  area: "area",
  grossThickness: "length",
  ntg: "fraction",
  porosity: "fraction",
  sw: "fraction",
  boi: "fvf",
  density: "density",
};

export type Limit = { min: number; max: number; minIncluded: boolean; maxIncluded: boolean };

export const PHYSICAL_LIMITS: Readonly<Record<CorrelatableKey, Limit>> = {
  area: { min: 0, max: Infinity, minIncluded: false, maxIncluded: false },
  grossThickness: { min: 0, max: Infinity, minIncluded: false, maxIncluded: false },
  ntg: { min: 0, max: 1, minIncluded: true, maxIncluded: true },
  porosity: { min: 0, max: 1, minIncluded: true, maxIncluded: true },
  sw: { min: 0, max: 1, minIncluded: true, maxIncluded: true },
  boi: { min: 1, max: Infinity, minIncluded: true, maxIncluded: false },
  density: { min: 0, max: Infinity, minIncluded: false, maxIncluded: false },
};

export function limitsIn(key: CorrelatableKey, unit: InputUnit): Limit {
  const limit = PHYSICAL_LIMITS[key];
  return { ...limit, min: fromSI(limit.min, unit), max: fromSI(limit.max, unit) };
}

export type Preset = {
  id: PresetId;
  label: string;
  inputs: { area: InputUnit; length: InputUnit; fraction: InputUnit; fvf: InputUnit; density: InputUnit };
  volume: VolumeUnit;
  mass: MassUnit;
  standardConditions: string;
};

export const PRESETS: Readonly<Record<PresetId, Preset>> = {
  uk: {
    id: "uk",
    label: "UK",
    inputs: { area: "km2", length: "m", fraction: "fraction", fvf: "rm3/Sm3", density: "kg/m3" },
    volume: "MMSTB",
    mass: "Mt",
    standardConditions: "60 °F and 14.696 psia",
  },
  us: {
    id: "us",
    label: "US",
    inputs: { area: "acre", length: "ft", fraction: "fraction", fvf: "rb/STB", density: "sg" },
    volume: "MMSTB",
    mass: "Mt",
    standardConditions: "60 °F and 14.696 psia",
  },
  "middle-east": {
    id: "middle-east",
    label: "Middle East",
    inputs: { area: "acre", length: "ft", fraction: "fraction", fvf: "rb/STB", density: "sg" },
    volume: "MMSTB",
    mass: "Mt",
    standardConditions: "60 °F and 14.696 psia",
  },
  norway: {
    id: "norway",
    label: "Norway",
    inputs: { area: "km2", length: "m", fraction: "fraction", fvf: "rm3/Sm3", density: "kg/m3" },
    volume: "e6Sm3",
    mass: "Mt",
    standardConditions: "15 °C and 101.325 kPa",
  },
  canada: {
    id: "canada",
    label: "Canada",
    inputs: { area: "ha", length: "m", fraction: "fraction", fvf: "rm3/Sm3", density: "kg/m3" },
    volume: "e6m3",
    mass: "Mt",
    standardConditions: "15 °C and 101.325 kPa",
  },
};

export function defaultUnitFor(key: CorrelatableKey, preset: PresetId): InputUnit {
  const dimension = INPUT_DIMENSION[key] as keyof Preset["inputs"];
  return PRESETS[preset].inputs[dimension];
}

export function outputUnitFor(preset: PresetId, output?: OutputUnit): OutputUnit {
  return output ?? PRESETS[preset].volume;
}

export function isMassUnit(unit: OutputUnit): unit is MassUnit {
  return UNITS[unit].dimension === "mass";
}

export function apiGravity(densityKgPerM3: number): number {
  return 141.5 / (densityKgPerM3 / WATER_DENSITY_60F) - 131.5;
}

const SIGNIFICANT = new Intl.NumberFormat("en-GB", {
  minimumSignificantDigits: 3,
  maximumSignificantDigits: 3,
});
const ONE_DECIMAL = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const TWO_SIGNIFICANT = new Intl.NumberFormat("en-GB", { minimumSignificantDigits: 2, maximumSignificantDigits: 2 });

export const ONE_DECIMAL_FROM = 10;
export const WHOLE_FROM = 1_000_000;

const minus = (text: string) => text.replace("-", "−");

export function formatNumber(value: number): string {
  if (Number.isNaN(value)) return "not a number";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const v = value === 0 ? 0 : value;
  const size = Math.abs(Math.round(v * 10) / 10);
  if (size >= WHOLE_FROM) return minus(WHOLE.format(v));
  if (Math.abs(v) >= ONE_DECIMAL_FROM) return minus(ONE_DECIMAL.format(v));
  return minus(SIGNIFICANT.format(v));
}

const COUNT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 3 });

export function formatCount(value: number): string {
  return minus(COUNT.format(value));
}

export function formatPercent(share: number): string {
  if (Number.isNaN(share)) return "not a number";
  if (!Number.isFinite(share)) return share > 0 ? "∞" : "−∞";
  const percent = share * 100;
  if (percent === 0) return "0%";
  const text = Math.abs(percent) >= 0.995 ? ONE_DECIMAL.format(percent) : TWO_SIGNIFICANT.format(percent);
  return `${minus(text)}%`;
}

export function formatQuantity(value: number, unit: UnitId): string {
  const number = formatNumber(value);
  if (unit === "fraction") return number;
  if (unit === "percent") return `${number}%`;
  return `${number} ${UNITS[unit].label}`;
}
