export type InputKey = "area" | "grossThickness" | "ntg" | "porosity" | "sw" | "boi";
export type CorrelatableKey = InputKey | "density";

export const INPUT_KEYS: readonly InputKey[] = ["area", "grossThickness", "ntg", "porosity", "sw", "boi"];
export const ALL_KEYS: readonly CorrelatableKey[] = [...INPUT_KEYS, "density"];

export type AreaUnit = "m2" | "km2" | "ha" | "acre" | "ft2" | "mi2";
export type LengthUnit = "m" | "ft";
export type FractionUnit = "fraction" | "percent";
export type FvfUnit = "rm3/Sm3" | "rb/STB";
export type DensityUnit = "kg/m3" | "t/m3" | "sg";
export type InputUnit = AreaUnit | LengthUnit | FractionUnit | FvfUnit | DensityUnit;

export type VolumeUnit =
  | "Sm3"
  | "e3Sm3"
  | "e6Sm3"
  | "e9Sm3"
  | "m3"
  | "e3m3"
  | "e6m3"
  | "bbl"
  | "Mbbl"
  | "MMbbl"
  | "STB"
  | "MSTB"
  | "MMSTB"
  | "BSTB";
export type MassUnit = "t" | "kt" | "Mt";
export type OutputUnit = VolumeUnit | MassUnit;
export type UnitId = InputUnit | OutputUnit;

export type Dimension = "area" | "length" | "fraction" | "fvf" | "density" | "volume" | "mass";

export type PresetId = "uk" | "us" | "middle-east" | "norway" | "canada";

export type Distribution =
  | { type: "fixed"; value: number }
  | { type: "lognormal" | "normal" | "beta"; p90: number; p50?: number; p10: number }
  | { type: "lognormal" | "normal" | "beta"; mean: number; sd: number }
  | { type: "triangular" | "pert"; min: number; mode: number; max: number }
  | { type: "uniform"; min: number; max: number };

export type DistributionType = Distribution["type"];

export type Bounds = { min?: number; max?: number };

export type Input = {
  unit: InputUnit;
  bounds?: Bounds;
  dist: Distribution;
};

export type Correlation = { a: CorrelatableKey; b: CorrelatableKey; spearman: number };

export type Sampling = "lhs" | "mc";

export type Case = {
  schema: 1;
  meta: { name: string; notes?: string; createdAt: string };
  units: { preset: PresetId; output?: OutputUnit };
  inputs: Record<InputKey, Input> & { density?: Input };
  correlations: Correlation[];
  simulation: { runs: number; seed: number; sampling: Sampling };
};

export type Severity = "error" | "warning";

export type RuleId =
  | "missing-value"
  | "order"
  | "physical-limit"
  | "bounds"
  | "fit"
  | "correlation"
  | "mass-without-density"
  | "simulation"
  | "truncation"
  | "p50-mismatch"
  | "not-settled"
  | "positive-porosity-sw"
  | "density-range";

export type Message = {
  severity: Severity;
  rule: RuleId;
  field: string;
  text: string;
};
