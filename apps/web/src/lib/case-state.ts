import {
  FIELD_LABELS,
  INPUT_DIMENSION,
  Truncated,
  Z90,
  convert,
  defaultUnitFor,
  fit,
  limitsIn,
  unitsOf,
  type Case,
  type CorrelatableKey,
  type Correlation,
  type Distribution,
  type DistributionType,
  type Input,
  type InputUnit,
  type Limit,
  type Message,
  type OutputUnit,
  type PresetId,
  type Sampling,
} from "@poros/engine";
import { quantityText } from "./labels";
import { roundTo } from "./number";

export type DistField = "value" | "p90" | "p50" | "p10" | "mean" | "sd" | "min" | "mode" | "max";
export type DistForm = "percentiles" | "moments";
export type Percentiles = { p90: number; p50: number; p10: number };

const ALL_FIELDS: readonly DistField[] = ["value", "p90", "p50", "p10", "mean", "sd", "min", "mode", "max"];

export const DIST_LABELS: Readonly<Record<DistributionType, string>> = {
  lognormal: "Lognormal",
  normal: "Normal",
  beta: "Beta",
  triangular: "Triangular",
  pert: "PERT",
  uniform: "Uniform",
  fixed: "Fixed",
};

const DIST_ORDER: readonly DistributionType[] = ["lognormal", "normal", "beta", "triangular", "pert", "uniform", "fixed"];

export const TRIANGLE_SPREAD = 1.81;
export const DEFAULT_DENSITY_KG_PER_M3: Percentiles = { p90: 830, p50: 850, p10: 870 };

export function fieldsOf(dist: Distribution): DistField[] {
  switch (dist.type) {
    case "fixed":
      return ["value"];
    case "uniform":
      return ["min", "max"];
    case "triangular":
    case "pert":
      return ["min", "mode", "max"];
    default:
      return "mean" in dist ? ["mean", "sd"] : ["p90", "p50", "p10"];
  }
}

export function formOf(dist: Distribution): DistForm | null {
  if (dist.type === "lognormal" || dist.type === "normal" || dist.type === "beta") return "mean" in dist ? "moments" : "percentiles";
  return null;
}

export function fieldValue(dist: Distribution, field: DistField): number | undefined {
  const value = (dist as Record<string, unknown>)[field];
  return typeof value === "number" ? value : undefined;
}

export function hasFiniteRange(key: CorrelatableKey, input: Input): boolean {
  const limit = limitsIn(key, input.unit);
  const min = input.bounds?.min ?? limit.min;
  const max = input.bounds?.max ?? limit.max;
  return Number.isFinite(min) && Number.isFinite(max);
}

export function choicesFor(key: CorrelatableKey, input: Input): { type: DistributionType; available: boolean }[] {
  const ranged = hasFiniteRange(key, input);
  return DIST_ORDER.map((type) => ({ type, available: type !== "beta" || ranged }));
}

export function unitChoices(key: CorrelatableKey): InputUnit[] {
  return unitsOf(INPUT_DIMENSION[key]).map((unit) => unit.id as InputUnit);
}

export function convertDistribution(dist: Distribution, from: InputUnit, to: InputUnit): Distribution {
  if (from === to) return dist;
  const out: Record<string, unknown> = { ...dist };
  for (const field of ALL_FIELDS) {
    const value = out[field];
    if (typeof value === "number") out[field] = convert(value, from, to);
  }
  return out as Distribution;
}

export function convertInput(input: Input, to: InputUnit): Input {
  if (input.unit === to) return input;
  const converted: Input = { ...input, unit: to, dist: convertDistribution(input.dist, input.unit, to) };
  if (input.bounds) {
    converted.bounds = {};
    if (input.bounds.min !== undefined) converted.bounds.min = convert(input.bounds.min, input.unit, to);
    if (input.bounds.max !== undefined) converted.bounds.max = convert(input.bounds.max, input.unit, to);
  }
  return converted;
}

export function percentilesOf(key: CorrelatableKey, input: Input): Percentiles | null {
  const limit = limitsIn(key, input.unit);
  const lower = input.bounds?.min ?? limit.min;
  const upper = input.bounds?.max ?? limit.max;
  try {
    const fitted = fit(input.dist, { min: lower, max: upper });
    if (!fitted.ok) return roughPercentiles(input.dist);
    const p = new Truncated(fitted.model, lower, upper).percentiles();
    return [p.p90, p.p50, p.p10].every(Number.isFinite) ? p : roughPercentiles(input.dist);
  } catch {
    return roughPercentiles(input.dist);
  }
}

function roughPercentiles(dist: Distribution): Percentiles | null {
  const v = (field: DistField) => fieldValue(dist, field);
  const finite = (...values: (number | undefined)[]) => values.every((value) => value !== undefined && Number.isFinite(value));
  const p90 = v("p90") ?? v("min") ?? v("value");
  const p10 = v("p10") ?? v("max") ?? v("value");
  if (!finite(p90, p10)) return null;
  const p50 = v("p50") ?? v("mode") ?? v("mean") ?? (p90! + p10!) / 2;
  return finite(p50) ? { p90: p90!, p50: p50!, p10: p10! } : null;
}

function below(value: number, limit: Limit): boolean {
  return limit.minIncluded ? value < limit.min : value <= limit.min;
}

function above(value: number, limit: Limit): boolean {
  return limit.maxIncluded ? value > limit.max : value >= limit.max;
}

export function seedDistribution(type: DistributionType, form: DistForm, p: Percentiles, limit: Limit): Distribution {
  const r = (value: number) => roundTo(value, 4);
  const low = (value: number) => (below(value, limit) ? (limit.minIncluded ? limit.min : (limit.min + p.p90) / 2) : value);
  const high = (value: number) => (above(value, limit) ? (limit.maxIncluded ? limit.max : (limit.max + p.p10) / 2) : value);
  switch (type) {
    case "fixed":
      return { type, value: r(p.p50) };
    case "triangular":
    case "pert":
      return {
        type,
        min: r(low(p.p50 - TRIANGLE_SPREAD * (p.p50 - p.p90))),
        mode: r(p.p50),
        max: r(high(p.p50 + TRIANGLE_SPREAD * (p.p10 - p.p50))),
      };
    case "uniform": {
      const span = (p.p10 - p.p90) / 0.8;
      return { type, min: r(low(p.p90 - 0.1 * span)), max: r(high(p.p10 + 0.1 * span)) };
    }
    default:
      if (form === "moments") {
        return { type, mean: r(0.3 * p.p90 + 0.4 * p.p50 + 0.3 * p.p10), sd: r((p.p10 - p.p90) / (2 * Z90)) };
      }
      return { type, p90: r(p.p90), p50: r(p.p50), p10: r(p.p10) };
  }
}

export function defaultDensity(preset: PresetId): Input {
  const unit = defaultUnitFor("density", preset);
  const value = (kg: number) => roundTo(convert(kg, "kg/m3", unit), 3);
  const p = DEFAULT_DENSITY_KG_PER_M3;
  return { unit, dist: { type: "normal", p90: value(p.p90), p50: value(p.p50), p10: value(p.p10) } };
}

export type CaseAction =
  | { type: "load"; value: Case }
  | { type: "rename"; name: string }
  | { type: "preset"; preset: PresetId }
  | { type: "output"; unit: OutputUnit }
  | { type: "unit"; key: CorrelatableKey; unit: InputUnit }
  | { type: "distribution"; key: CorrelatableKey; dist: DistributionType }
  | { type: "form"; key: CorrelatableKey; form: DistForm }
  | { type: "field"; key: CorrelatableKey; field: DistField; value: number }
  | { type: "add-density" }
  | { type: "remove-density" }
  | { type: "add-correlation"; pair: Correlation }
  | { type: "set-correlation"; index: number; pair: Partial<Correlation> }
  | { type: "remove-correlation"; index: number }
  | { type: "runs"; value: number }
  | { type: "seed"; value: number }
  | { type: "sampling"; value: Sampling };

function inputOf(c: Case, key: CorrelatableKey): Input | undefined {
  return c.inputs[key as keyof Case["inputs"]];
}

function withInput(c: Case, key: CorrelatableKey, update: (input: Input) => Input): Case {
  const input = inputOf(c, key);
  if (!input) return c;
  const next = update(input);
  return next === input ? c : { ...c, inputs: { ...c.inputs, [key]: next } };
}

function reseed(key: CorrelatableKey, input: Input, type: DistributionType, form: DistForm): Input {
  const p = percentilesOf(key, input);
  if (!p) return { ...input, dist: seedDistribution(type, form, { p90: NaN, p50: NaN, p10: NaN }, limitsIn(key, input.unit)) };
  return { ...input, dist: seedDistribution(type, form, p, limitsIn(key, input.unit)) };
}

export function caseReducer(c: Case, action: CaseAction): Case {
  switch (action.type) {
    case "load":
      return action.value;
    case "rename":
      return { ...c, meta: { ...c.meta, name: action.name } };
    case "preset": {
      const inputs = { ...c.inputs } as Case["inputs"];
      for (const key of Object.keys(inputs) as CorrelatableKey[]) {
        const input = inputOf(c, key);
        if (input) (inputs as Record<string, Input>)[key] = convertInput(input, defaultUnitFor(key, action.preset));
      }
      const output = c.units.output;
      const keepOutput = output !== undefined && (output === "t" || output === "kt" || output === "Mt");
      return { ...c, inputs, units: keepOutput ? { preset: action.preset, output } : { preset: action.preset } };
    }
    case "output":
      return { ...c, units: { ...c.units, output: action.unit } };
    case "unit":
      return withInput(c, action.key, (input) => convertInput(input, action.unit));
    case "distribution":
      return withInput(c, action.key, (input) =>
        input.dist.type === action.dist ? input : reseed(action.key, input, action.dist, formOf(input.dist) ?? "percentiles"),
      );
    case "form":
      return withInput(c, action.key, (input) =>
        formOf(input.dist) === null || formOf(input.dist) === action.form ? input : reseed(action.key, input, input.dist.type, action.form),
      );
    case "field":
      return withInput(c, action.key, (input) => ({ ...input, dist: { ...input.dist, [action.field]: action.value } as Distribution }));
    case "add-density":
      return c.inputs.density ? c : { ...c, inputs: { ...c.inputs, density: defaultDensity(c.units.preset) } };
    case "remove-density": {
      if (!c.inputs.density) return c;
      const { density: _removed, ...rest } = c.inputs;
      void _removed;
      return {
        ...c,
        inputs: rest as Case["inputs"],
        correlations: c.correlations.filter((pair) => pair.a !== "density" && pair.b !== "density"),
      };
    }
    case "add-correlation":
      return { ...c, correlations: [...c.correlations, action.pair] };
    case "set-correlation":
      return {
        ...c,
        correlations: c.correlations.map((pair, index) => (index === action.index ? { ...pair, ...action.pair } : pair)),
      };
    case "remove-correlation":
      return { ...c, correlations: c.correlations.filter((_, index) => index !== action.index) };
    case "runs":
      return { ...c, simulation: { ...c.simulation, runs: action.value } };
    case "seed":
      return { ...c, simulation: { ...c.simulation, seed: action.value } };
    case "sampling":
      return { ...c, simulation: { ...c.simulation, sampling: action.value } };
  }
}

const SUGGESTED_PAIRS: readonly [CorrelatableKey, CorrelatableKey][] = [
  ["porosity", "sw"],
  ["ntg", "porosity"],
  ["ntg", "sw"],
  ["density", "boi"],
  ["area", "grossThickness"],
];

export function suggestPair(c: Case): Correlation {
  const present = (key: CorrelatableKey) => inputOf(c, key) !== undefined;
  const taken = (a: CorrelatableKey, b: CorrelatableKey) => c.correlations.some((pair) => (pair.a === a && pair.b === b) || (pair.a === b && pair.b === a));
  const free = SUGGESTED_PAIRS.find(([a, b]) => present(a) && present(b) && !taken(a, b));
  if (free) return { a: free[0], b: free[1], spearman: 0 };
  const keys = (Object.keys(c.inputs) as CorrelatableKey[]).filter(present);
  for (const a of keys) for (const b of keys) if (a < b && !taken(a, b)) return { a, b, spearman: 0 };
  return { a: "porosity", b: "sw", spearman: 0 };
}

export function messagesAt(messages: readonly Message[], prefix: string): Message[] {
  return messages.filter((message) => message.field === prefix || message.field.startsWith(`${prefix}.`));
}

export function fieldMessages(messages: readonly Message[], key: CorrelatableKey, field: DistField): Message[] {
  return messages.filter((message) => message.field === `inputs.${key}.dist.${field}`);
}

export function enteredText(input: Input): string {
  return fieldsOf(input.dist)
    .map((field) => {
      const value = fieldValue(input.dist, field);
      return value === undefined ? "" : `${FIELD_LABELS[field]} ${quantityText(value, input.unit)}`;
    })
    .filter(Boolean)
    .join(", ");
}
