import { imanConover, involvedKeys, targetMatrix } from "./correlation";
import { inOutputUnit, standardVolume, type Columns } from "./model";
import { stream } from "./rng";
import { uniforms } from "./sampling";
import { contributions, deterministic, spider, tornado, varyingKeys, type Sensitivity } from "./sensitivity";
import {
  convergence,
  exceedance,
  histogram,
  logProbability,
  lognormalFit,
  ordered,
  rankPositions,
  settledState,
  pearson,
  summarise,
  type ConvergencePoint,
  type Exceedance,
  type Histogram,
  type LogNormalFit,
  type LogProbabilityPoint,
  type Settled,
  type Summary,
} from "./statistics";
import { PRESETS, formatCount, formatPercent } from "./units";
import { validateCase, type Prepared } from "./validate";
import { ENGINE_VERSION } from "./version";
import { ALL_KEYS, INPUT_KEYS, type Case, type CorrelatableKey, type Message, type OutputUnit, type Sampling } from "./types";

export const DISPLAY_SAMPLE = 5_000;

export type InputResult = {
  key: CorrelatableKey;
  unit: string;
  fixed: boolean;
  effective: { p90: number; p50: number; p10: number };
  excluded: number;
  display: Float64Array;
};

export type RunOptions = { columns?: boolean };

export type AchievedCorrelation = { a: CorrelatableKey; b: CorrelatableKey; target: number; achieved: number };

export type RunResult = {
  ok: true;
  engineVersion: string;
  name: string;
  runs: number;
  seed: number;
  sampling: Sampling;
  unit: OutputUnit;
  standardConditions: string;
  values: Float64Array;
  display: Float64Array;
  summary: Summary;
  settled: Settled;
  exceedance: Exceedance;
  histogram: Histogram;
  lognormal: LogNormalFit;
  logProbability: LogProbabilityPoint[];
  convergence: ConvergencePoint[];
  sensitivity: Sensitivity;
  correlations: AchievedCorrelation[];
  inputs: Partial<Record<CorrelatableKey, InputResult>>;
  columns?: Partial<Record<CorrelatableKey, Float64Array>>;
  warnings: Message[];
  elapsedMs: number;
};

export type RunFailure = {
  ok: false;
  engineVersion: string;
  errors: Message[];
  warnings: Message[];
};

function sampleColumns(prepared: Prepared, runs: number, seed: number, sampling: Sampling): Map<CorrelatableKey, Float64Array> {
  const columns = new Map<CorrelatableKey, Float64Array>();
  for (const key of ALL_KEYS) {
    const input = prepared.inputs[key];
    if (!input) continue;
    const column = input.fixed
      ? new Float64Array(runs).fill(input.truncated.quantile(0.5))
      : input.truncated.sample(uniforms(stream(seed, key), runs, sampling));
    for (let i = 0; i < runs; i++) column[i] *= input.factor;
    columns.set(key, column);
  }
  return columns;
}

function correlate(
  columns: Map<CorrelatableKey, Float64Array>,
  ranks: Map<CorrelatableKey, Float64Array>,
  prepared: Prepared,
  seed: number,
): void {
  if (prepared.correlations.length === 0) return;
  const keys = involvedKeys(ALL_KEYS, prepared.correlations);
  const reordered = imanConover(
    keys.map((key) => columns.get(key)!),
    targetMatrix(keys, prepared.correlations),
    stream(seed, "correlation"),
  );
  keys.forEach((key, i) => {
    columns.set(key, reordered.columns[i]);
    ranks.set(key, reordered.ranks[i]);
  });
}

export function notSettledWarning(settled: Settled): Message | null {
  if (settled.settled) return null;
  return {
    severity: "warning",
    rule: "not-settled",
    field: "simulation.runs",
    text: `The run has not settled: the widest interval is ±${formatPercent(settled.widest)}. About ${formatCount(settled.suggestedRuns!)} runs would settle it.`,
  };
}

export function runPrepared(c: Case, prepared: Prepared, warnings: Message[] = [], options: RunOptions = {}): RunResult {
  const started = performance.now();
  const { runs, seed, sampling } = c.simulation;
  const columns = sampleColumns(prepared, runs, seed, sampling);
  const ranks = new Map<CorrelatableKey, Float64Array>();
  correlate(columns, ranks, prepared, seed);

  const standard = standardVolume(Object.fromEntries(INPUT_KEYS.map((key) => [key, columns.get(key)!])) as Columns);
  const values = inOutputUnit(standard, prepared.output, columns.get("density"));
  const output = ordered(values);
  const summary = summarise(values, output.sorted);
  const settled = settledState(summary);
  const fit = lognormalFit(output.sorted);

  const rankOf = (key: CorrelatableKey) => {
    if (!ranks.has(key)) ranks.set(key, rankPositions(columns.get(key)!));
    return ranks.get(key)!;
  };
  const keys = varyingKeys(prepared);
  for (const key of keys) rankOf(key);

  const correlations = prepared.correlations.map((pair) => ({
    a: pair.a,
    b: pair.b,
    target: pair.spearman,
    achieved: pearson(rankOf(pair.a), rankOf(pair.b)),
  }));

  const sensitivity: Sensitivity = {
    deterministic: deterministic(prepared),
    tornado: tornado(prepared),
    contributions: contributions(keys, ranks, output.ranks),
    spider: spider(prepared),
    overlapping: prepared.correlations.length > 0,
  };

  const display = Math.min(DISPLAY_SAMPLE, runs);
  const inputs: RunResult["inputs"] = {};
  for (const [key, column] of columns) {
    const input = prepared.inputs[key]!;
    const shown = new Float64Array(display);
    for (let i = 0; i < display; i++) shown[i] = column[i] / input.factor;
    inputs[key] = {
      key,
      unit: input.unit,
      fixed: input.fixed,
      effective: input.effective,
      excluded: input.excluded,
      display: shown,
    };
  }

  const settledWarning = notSettledWarning(settled);
  const entered = options.columns ? enteredColumns(columns, prepared) : undefined;
  return {
    ok: true,
    engineVersion: ENGINE_VERSION,
    name: c.meta.name,
    runs,
    seed,
    sampling,
    unit: prepared.output,
    standardConditions: PRESETS[c.units.preset].standardConditions,
    values,
    display: values.slice(0, display),
    summary,
    settled,
    exceedance: exceedance(output.sorted),
    histogram: histogram(output.sorted),
    lognormal: fit,
    logProbability: logProbability(output.sorted, fit),
    convergence: convergence(values),
    sensitivity,
    correlations,
    inputs,
    ...(entered ? { columns: entered } : {}),
    warnings: settledWarning ? [...warnings, settledWarning] : warnings,
    elapsedMs: performance.now() - started,
  };
}

function enteredColumns(columns: Map<CorrelatableKey, Float64Array>, prepared: Prepared): Partial<Record<CorrelatableKey, Float64Array>> {
  const out: Partial<Record<CorrelatableKey, Float64Array>> = {};
  for (const [key, column] of columns) {
    const factor = prepared.inputs[key]!.factor;
    const values = new Float64Array(column.length);
    for (let i = 0; i < column.length; i++) values[i] = column[i] / factor;
    out[key] = values;
  }
  return out;
}

export function runCase(c: Case, options: RunOptions = {}): RunResult | RunFailure {
  const validation = validateCase(c);
  if (!validation.ok || !validation.prepared) {
    return { ok: false, engineVersion: ENGINE_VERSION, errors: validation.errors, warnings: validation.warnings };
  }
  return runPrepared(c, validation.prepared, validation.warnings, options);
}

export function transferables(result: RunResult | RunFailure): ArrayBuffer[] {
  if (!result.ok) return [];
  const buffers = [
    result.values,
    result.display,
    result.exceedance.probability,
    result.exceedance.value,
    result.histogram.edges,
    result.histogram.counts,
    result.histogram.share,
    ...Object.values(result.inputs).map((input) => input!.display),
    ...Object.values(result.columns ?? {}),
  ].map((array) => array.buffer as ArrayBuffer);
  return [...new Set(buffers)];
}
