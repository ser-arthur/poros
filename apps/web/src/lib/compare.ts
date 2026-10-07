import {
  ALL_KEYS,
  INPUT_NAMES_IN_TEXT,
  UNITS,
  convert,
  formatNumber,
  formatPercent,
  outputUnitFor,
  type Case,
  type CorrelatableKey,
  type Input,
  type OutputUnit,
  type RunResult,
} from "@poros/engine";
import { convertInput } from "./case-state";

export type SeriesStyle = { color: string; dash?: string; label: string };

export const SERIES: readonly SeriesStyle[] = [
  { color: "var(--data)", label: "amber" },
  { color: "var(--series-1)", label: "blue" },
  { color: "var(--series-2)", label: "magenta" },
  { color: "var(--ink-1)", dash: "6 4", label: "dashed" },
];

export type Comparable = {
  unit: OutputUnit;
  factor: number;
  p90: number;
  p50: number;
  p10: number;
  mean: number;
  ratio: number;
  values: Float64Array;
  probability: Float64Array;
};

export function comparable(result: RunResult, unit: OutputUnit): Comparable | null {
  if (UNITS[result.unit].dimension !== UNITS[unit].dimension) return null;
  const factor = convert(1, result.unit, unit);
  const { summary, exceedance } = result;
  return {
    unit,
    factor,
    p90: summary.p90 * factor,
    p50: summary.p50 * factor,
    p10: summary.p10 * factor,
    mean: summary.mean * factor,
    ratio: summary.ratio,
    values: exceedance.value.map((value) => value * factor),
    probability: exceedance.probability,
  };
}

const same = (a: number | undefined, b: number | undefined) =>
  a === b || (a !== undefined && b !== undefined && Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)));

function sameInput(a: Input | undefined, b: Input | undefined): boolean {
  if (!a || !b) return a === b;
  const converted = convertInput(b, a.unit);
  if (a.dist.type !== converted.dist.type) return false;
  const left = a.dist as Record<string, unknown>;
  const right = converted.dist as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (key === "type") continue;
    if (!same(left[key] as number | undefined, right[key] as number | undefined)) return false;
  }
  return same(a.bounds?.min, converted.bounds?.min) && same(a.bounds?.max, converted.bounds?.max);
}

function pairKey(a: CorrelatableKey, b: CorrelatableKey): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function sameCorrelations(a: Case, b: Case): boolean {
  if (a.correlations.length !== b.correlations.length) return false;
  const left = new Map(a.correlations.map((pair) => [pairKey(pair.a, pair.b), pair.spearman]));
  return b.correlations.every((pair) => same(left.get(pairKey(pair.a, pair.b)), pair.spearman));
}

export function caseDifferences(base: Case, other: Case): string[] {
  const out: string[] = [];
  for (const key of ALL_KEYS) {
    const a = base.inputs[key as keyof Case["inputs"]];
    const b = other.inputs[key as keyof Case["inputs"]];
    if (!sameInput(a, b)) out.push(INPUT_NAMES_IN_TEXT[key]);
  }
  if (!sameCorrelations(base, other)) out.push("correlations");
  if (outputUnitFor(base.units.preset, base.units.output) !== outputUnitFor(other.units.preset, other.units.output)) out.push("output unit");
  if (base.units.preset !== other.units.preset) out.push("unit preset");
  if (base.simulation.runs !== other.simulation.runs) out.push("runs");
  if (base.simulation.seed !== other.simulation.seed) out.push("seed");
  if (base.simulation.sampling !== other.simulation.sampling) out.push("sampling");
  return out;
}

export function sentence(items: string[]): string {
  if (items.length === 0) return "";
  const text = items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function p50Shift(entry: Comparable, current: Comparable): number {
  return (entry.p50 - current.p50) / Math.abs(current.p50);
}

export function signedShare(share: number): string {
  if (share === 0) return "0%";
  return `${share > 0 ? "+" : "−"}${formatPercent(Math.abs(share))}`;
}

export function summaryLine(entries: { name: string; values: Comparable }[]): string | null {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.values.ratio - b.values.ratio);
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  const current = entries[0].values;
  const shift = Math.max(...entries.slice(1).map((entry) => Math.abs(p50Shift(entry.values, current))));
  const range =
    formatNumber(low.values.ratio) === formatNumber(high.values.ratio)
      ? `P10/P90 is ${formatNumber(low.values.ratio)} for every scenario`
      : `P10/P90 runs from ${formatNumber(low.values.ratio)} for ${low.name} to ${formatNumber(high.values.ratio)} for ${high.name}`;
  return `${range}, and the P50 moves by up to ${formatPercent(shift)} from the current case.`;
}

function savedLabel(savedAt: string | undefined): string {
  const date = savedAt ? new Date(savedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return "saved";
  return `saved ${date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
}

export function labelDuplicates<T extends { name: string; current: boolean; savedAt?: string }>(entries: T[]): T[] {
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.name, (counts.get(entry.name) ?? 0) + 1);
  const used = new Set(entries.filter((entry) => entry.current || counts.get(entry.name) === 1).map((entry) => entry.name));
  return entries.map((entry) => {
    if (entry.current || counts.get(entry.name) === 1) return entry;
    const base = `${entry.name} (${savedLabel(entry.savedAt)})`;
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base.slice(0, -1)}, ${n})`;
    used.add(name);
    return { ...entry, name };
  });
}
