import { conflictingPair, involvedKeys } from "./correlation";
import { type Model, Truncated, fit } from "./distributions";
import {
  UNITS,
  apiGravity,
  convert,
  formatCount,
  formatNumber,
  formatPercent,
  formatQuantity,
  isMassUnit,
  limitsIn,
  outputUnitFor,
  type Limit,
} from "./units";
import {
  ALL_KEYS,
  type Case,
  type CorrelatableKey,
  type Correlation,
  type Distribution,
  type Input,
  type InputUnit,
  type Message,
  type OutputUnit,
  type RuleId,
} from "./types";

export const MIN_RUNS = 1_000;
export const MAX_RUNS = 1_000_000;
export const MAX_SEED = 4_294_967_295;
export const TRUNCATION_WARNING = 0.01;
export const P50_WARNING = 0.05;
export const DENSITY_WARNING = 0.01;
export const DENSITY_RANGE: readonly [number, number] = [700, 1050];

export const INPUT_NAMES: Readonly<Record<CorrelatableKey, string>> = {
  area: "Area",
  grossThickness: "Gross thickness",
  ntg: "Net-to-gross",
  porosity: "Porosity",
  sw: "Water saturation",
  boi: "Boi",
  density: "Oil density",
};

export const INPUT_NAMES_IN_TEXT: Readonly<Record<CorrelatableKey, string>> = {
  area: "area",
  grossThickness: "gross thickness",
  ntg: "net-to-gross",
  porosity: "porosity",
  sw: "water saturation",
  boi: "Boi",
  density: "oil density",
};

type Field = "value" | "p90" | "p50" | "p10" | "mean" | "sd" | "min" | "mode" | "max";

export const FIELD_LABELS: Readonly<Record<Field, string>> = {
  value: "Value",
  p90: "P90 (low)",
  p50: "P50",
  p10: "P10 (high)",
  mean: "Mean",
  sd: "Standard deviation",
  min: "Minimum",
  mode: "Most likely",
  max: "Maximum",
};

export type PreparedInput = {
  key: CorrelatableKey;
  unit: InputUnit;
  factor: number;
  fixed: boolean;
  model: Model;
  truncated: Truncated;
  median: number;
  effective: { p90: number; p50: number; p10: number };
  excluded: number;
};

export type Prepared = {
  inputs: Partial<Record<CorrelatableKey, PreparedInput>>;
  output: OutputUnit;
  correlations: Correlation[];
};

export type Validation = {
  ok: boolean;
  errors: Message[];
  warnings: Message[];
  prepared: Prepared | null;
};

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const shown = (value: unknown) => (isNumber(value) ? ` (entered ${formatCount(value)})` : "");

type Values = Partial<Record<Field, unknown>>;

function requiredFields(dist: Distribution): Field[] {
  switch (dist.type) {
    case "fixed":
      return ["value"];
    case "triangular":
    case "pert":
      return ["min", "mode", "max"];
    case "uniform":
      return ["min", "max"];
    default:
      return "mean" in dist ? ["mean", "sd"] : ["p90", "p10"];
  }
}

function within(value: number, limit: Limit): boolean {
  const aboveMin = limit.minIncluded ? value >= limit.min : value > limit.min;
  const belowMax = limit.maxIncluded ? value <= limit.max : value < limit.max;
  return aboveMin && belowMax;
}

function limitText(key: CorrelatableKey, unit: InputUnit): string {
  if (key === "boi") return "must be 1.00 or above";
  if (unit === "percent") return "must lie between 0 and 100%";
  if (unit === "fraction") return "must lie between 0 and 1";
  return "must be above 0";
}

class Collector {
  readonly errors: Message[] = [];
  readonly warnings: Message[] = [];

  error(rule: RuleId, field: string, text: string): void {
    this.errors.push({ severity: "error", rule, field, text });
  }

  warn(rule: RuleId, field: string, text: string): void {
    this.warnings.push({ severity: "warning", rule, field, text });
  }
}

function checkInput(key: CorrelatableKey, input: Input, out: Collector): PreparedInput | null {
  const name = INPUT_NAMES[key];
  const unit = input.unit;
  const dist = input.dist;
  const values = dist as unknown as Values;
  const path = (field: string) => `inputs.${key}.dist.${field}`;
  const entered = (value: number) => formatQuantity(value, unit);
  const before = out.errors.length;

  const required = requiredFields(dist);
  for (const field of required) {
    if (!isNumber(values[field])) out.error("missing-value", path(field), `${name}: enter a number for ${FIELD_LABELS[field]}.`);
  }
  const bounds = input.bounds ?? {};
  for (const side of ["min", "max"] as const) {
    if (side in bounds && !isNumber(bounds[side])) {
      out.error("missing-value", `inputs.${key}.bounds.${side}`, `${name}: enter a number for the ${side === "min" ? "lower" : "upper"} bound, or remove it.`);
    }
  }
  if (out.errors.length > before) return null;

  const hasP50 = isNumber(values.p50);
  const v = values as Record<Field, number>;
  if (required.includes("p90")) {
    if (!(v.p90 < v.p10)) out.error("order", path("p90"), `${name}: P90 (low) must be below P10 (high).`);
    else if (hasP50 && !(v.p90 < v.p50 && v.p50 < v.p10)) out.error("order", path("p50"), `${name}: P50 must lie between P90 (low) and P10 (high).`);
  }
  if (required.includes("min")) {
    if (!(v.min < v.max)) out.error("order", path("min"), `${name}: Minimum must be below Maximum.`);
    else if (required.includes("mode") && !(v.min <= v.mode && v.mode <= v.max)) {
      out.error("order", path("mode"), `${name}: Most likely must lie between Minimum and Maximum.`);
    }
  }

  const limit = limitsIn(key, unit);
  const reason = key === "boi" ? " Oil cannot expand on its way to surface." : "";
  for (const field of [...required, ...(hasP50 ? (["p50"] as Field[]) : [])]) {
    if (field === "sd") {
      if (!(v.sd > 0)) out.error("physical-limit", path("sd"), `${name}: Standard deviation must be above 0 (entered ${entered(v.sd)}).`);
    } else if (!within(v[field], limit)) {
      out.error("physical-limit", path(field), `${name}: ${FIELD_LABELS[field]} ${limitText(key, unit)} (entered ${entered(v[field])}).${reason}`);
    }
  }
  if (out.errors.length > before) return null;

  let lower = limit.min;
  let upper = limit.max;
  if (isNumber(bounds.min)) {
    if (bounds.min < limit.min) {
      out.error("bounds", `inputs.${key}.bounds.min`, `${name}: the lower bound must not be below the physical limit of ${entered(limit.min)} (entered ${entered(bounds.min)}). Bounds can only tighten the limits.`);
    } else lower = bounds.min;
  }
  if (isNumber(bounds.max)) {
    if (bounds.max > limit.max) {
      out.error("bounds", `inputs.${key}.bounds.max`, `${name}: the upper bound must not be above the physical limit of ${entered(limit.max)} (entered ${entered(bounds.max)}). Bounds can only tighten the limits.`);
    } else upper = bounds.max;
  }
  if (out.errors.length > before) return null;
  if (!(lower < upper)) {
    out.error("bounds", `inputs.${key}.bounds`, `${name}: the lower bound must be below the upper bound (entered ${entered(lower)} and ${entered(upper)}).`);
    return null;
  }
  if (dist.type === "fixed" && !(dist.value >= lower && dist.value <= upper)) {
    out.error("bounds", path("value"), `${name}: Value must lie within the bounds (entered ${entered(dist.value)}).`);
    return null;
  }

  const fitted = fit(dist, { min: limit.min, max: limit.max });
  if (!fitted.ok) {
    out.error("fit", `inputs.${key}.dist`, fitMessage(name, fitted.reason, v, entered));
    return null;
  }
  const truncated = new Truncated(fitted.model, lower, upper);
  if (!(truncated.retained > 1e-12)) {
    out.error("bounds", `inputs.${key}.bounds`, `${name}: no part of the distribution lies within the bounds. Widen the bounds or move the distribution.`);
    return null;
  }
  const effective = truncated.percentiles();
  const fixed = dist.type === "fixed";
  if (!fixed && truncated.excluded > TRUNCATION_WARNING) {
    out.warn(
      "truncation",
      `inputs.${key}.dist`,
      `${name}: ${formatPercent(truncated.excluded)} of the fitted distribution lies outside its limits, so the run uses P90 (low) ${entered(effective.p90)}, P50 ${entered(effective.p50)} and P10 (high) ${entered(effective.p10)}.`,
    );
  }
  if (hasP50 && !("mean" in dist) && Math.abs(v.p50 - fitted.median) > P50_WARNING * Math.abs(fitted.median)) {
    const gap = Math.abs(v.p50 - fitted.median) / Math.abs(fitted.median);
    out.warn(
      "p50-mismatch",
      path("p50"),
      `${name}: the entered P50 (${entered(v.p50)}) is ${formatPercent(gap)} from the fitted median (${entered(fitted.median)}). P90 (low) and P10 (high) set the fit, so check the entries.`,
    );
  }
  if (key === "density") {
    const [low, high] = DENSITY_RANGE.map((value) => convert(value, "kg/m3", unit));
    const outside = truncated.cdf(low) + 1 - truncated.cdf(high);
    if (outside > DENSITY_WARNING) {
      out.warn(
        "density-range",
        `inputs.density.dist`,
        `Oil density: ${formatPercent(outside)} of the distribution lies outside 0.70 to 1.05 t/m³ (about ${Math.round(apiGravity(DENSITY_RANGE[0]))} to ${Math.round(apiGravity(DENSITY_RANGE[1]))} °API), the span from condensate to extra-heavy oil.`,
      );
    }
  }
  return {
    key,
    unit,
    factor: UNITS[unit].toSI,
    fixed,
    model: fitted.model,
    truncated,
    median: fitted.median,
    effective,
    excluded: truncated.excluded,
  };
}

function fitMessage(name: string, reason: string, v: Record<Field, number>, entered: (value: number) => string): string {
  switch (reason) {
    case "lognormal-needs-positive":
      return `${name}: a lognormal distribution needs values above 0. Raise the entries or choose another distribution.`;
    case "beta-needs-range":
      return `${name}: a beta distribution needs a fixed range, such as 0 to 1. Choose lognormal, triangular or PERT.`;
    case "beta-sd-too-large":
      return `${name}: a beta distribution with mean ${entered(v.mean)} cannot have a standard deviation of ${entered(v.sd)}. Enter a smaller standard deviation.`;
    case "beta-needs-interior":
      return `${name}: a beta distribution needs P90 (low) and P10 (high) strictly inside its range.`;
    default:
      return `${name}: no beta distribution reproduces P90 (low) ${entered(v.p90)} and P10 (high) ${entered(v.p10)}. Narrow the range or choose another distribution.`;
  }
}

function checkCorrelations(c: Case, prepared: Prepared["inputs"], out: Collector): Correlation[] {
  const valid: Correlation[] = [];
  const seen = new Set<string>();
  c.correlations.forEach((pair, index) => {
    const field = `correlations.${index}`;
    const a = INPUT_NAMES_IN_TEXT[pair.a];
    const b = INPUT_NAMES_IN_TEXT[pair.b];
    const both = `${a[0].toUpperCase()}${a.slice(1)} and ${b}`;
    if (pair.a === pair.b) {
      out.error("correlation", field, `A correlation needs two different inputs (${a} entered twice).`);
      return;
    }
    if (!isNumber(pair.spearman)) {
      out.error("missing-value", field, `${both}: enter a number for the correlation.`);
      return;
    }
    if (!(pair.spearman > -1 && pair.spearman < 1)) {
      out.error("correlation", field, `${both}: the correlation must lie strictly between −1 and 1 (entered ${formatNumber(pair.spearman)}).`);
      return;
    }
    const key = [pair.a, pair.b].sort().join("|");
    if (seen.has(key)) {
      out.error("correlation", field, `${both} are correlated twice. Keep one of the two entries.`);
      return;
    }
    seen.add(key);
    for (const [self, other] of [
      [pair.a, pair.b],
      [pair.b, pair.a],
    ] as const) {
      if (!c.inputs[self]) {
        out.error("correlation", field, `${INPUT_NAMES[self]} is not entered, so it cannot be correlated with ${INPUT_NAMES_IN_TEXT[other]}.`);
        return;
      }
      if (c.inputs[self]!.dist.type === "fixed") {
        out.error("correlation", field, `${INPUT_NAMES[self]} is fixed, so it cannot be correlated with ${INPUT_NAMES_IN_TEXT[other]}. Give it a distribution or remove the correlation.`);
        return;
      }
    }
    if (key === "porosity|sw" && pair.spearman > 0) {
      out.warn("positive-porosity-sw", field, "Porosity and water saturation are positively correlated. Clastic water-wet rock usually shows a negative correlation, so check the sign.");
    }
    valid.push(pair);
  });
  const ready = valid.filter((pair) => prepared[pair.a] && prepared[pair.b]);
  if (ready.length === valid.length && valid.length > 0) {
    const conflict = conflictingPair(involvedKeys(ALL_KEYS, valid), valid);
    if (conflict) {
      out.error(
        "correlation",
        `correlations.${c.correlations.indexOf(conflict)}`,
        `These correlations cannot all hold together. Change ${INPUT_NAMES_IN_TEXT[conflict.a]} and ${INPUT_NAMES_IN_TEXT[conflict.b]} (${formatNumber(conflict.spearman)}) or one of the pairs it shares an input with.`,
      );
    }
  }
  return valid;
}

export function validateCase(c: Case): Validation {
  const out = new Collector();
  const inputs: Prepared["inputs"] = {};
  for (const key of ALL_KEYS) {
    const input = c.inputs[key];
    if (!input) continue;
    const prepared = checkInput(key, input, out);
    if (prepared) inputs[key] = prepared;
  }
  const correlations = checkCorrelations(c, inputs, out);
  const output = outputUnitFor(c.units.preset, c.units.output);
  if (isMassUnit(output) && !c.inputs.density) {
    out.error("mass-without-density", "units.output", `Results in ${UNITS[output].label} need an oil density. Add a density or choose a volume unit.`);
  }
  const { runs, seed } = c.simulation;
  if (!(Number.isInteger(runs) && runs >= MIN_RUNS && runs <= MAX_RUNS)) {
    out.error("simulation", "simulation.runs", `Runs must be a whole number from 1,000 to 1,000,000${shown(runs)}.`);
  }
  if (!(Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED)) {
    out.error("simulation", "simulation.seed", `Seed must be a whole number from 0 to 4,294,967,295${shown(seed)}.`);
  }
  const ok = out.errors.length === 0;
  return { ok, errors: out.errors, warnings: out.warnings, prepared: ok ? { inputs, output, correlations } : null };
}
