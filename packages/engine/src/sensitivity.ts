import { outputAt, type Point } from "./model";
import { pearson } from "./statistics";
import { isMassUnit } from "./units";
import { INPUT_KEYS, type CorrelatableKey } from "./types";
import type { Prepared } from "./validate";

export const SPIDER_STEPS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

export type TornadoBar = {
  key: CorrelatableKey;
  inputLow: number;
  inputHigh: number;
  outputAtLow: number;
  outputAtHigh: number;
  width: number;
};

export type RankContribution = { key: CorrelatableKey; rank: number; share: number };

export type SpiderLine = { key: CorrelatableKey; percentiles: number[]; inputs: number[]; values: number[] };

export type Sensitivity = {
  deterministic: number;
  tornado: TornadoBar[];
  contributions: RankContribution[];
  spider: SpiderLine[];
  overlapping: boolean;
};

export function varyingKeys(prepared: Prepared): CorrelatableKey[] {
  const keys: CorrelatableKey[] = INPUT_KEYS.filter((key) => !prepared.inputs[key]!.fixed);
  if (isMassUnit(prepared.output) && prepared.inputs.density && !prepared.inputs.density.fixed) keys.push("density");
  return keys;
}

function valueAt(prepared: Prepared, key: CorrelatableKey, p: number): number {
  const input = prepared.inputs[key]!;
  return input.truncated.quantile(p) * input.factor;
}

export function evaluate(prepared: Prepared, key?: CorrelatableKey, p = 0.5): number {
  const point = {} as Point;
  for (const name of INPUT_KEYS) point[name] = valueAt(prepared, name, name === key ? p : 0.5);
  const density = prepared.inputs.density ? valueAt(prepared, "density", key === "density" ? p : 0.5) : undefined;
  return outputAt(point, prepared.output, density);
}

export function deterministic(prepared: Prepared): number {
  return evaluate(prepared);
}

export function tornado(prepared: Prepared): TornadoBar[] {
  return varyingKeys(prepared)
    .map((key) => {
      const input = prepared.inputs[key]!;
      const outputAtLow = evaluate(prepared, key, 0.1);
      const outputAtHigh = evaluate(prepared, key, 0.9);
      return {
        key,
        inputLow: input.effective.p90,
        inputHigh: input.effective.p10,
        outputAtLow,
        outputAtHigh,
        width: Math.abs(outputAtHigh - outputAtLow),
      };
    })
    .sort((a, b) => b.width - a.width);
}

export function spider(prepared: Prepared): SpiderLine[] {
  return varyingKeys(prepared).map((key) => {
    const input = prepared.inputs[key]!;
    return {
      key,
      percentiles: SPIDER_STEPS.map((p) => Math.round(p * 100)),
      inputs: SPIDER_STEPS.map((p) => input.truncated.quantile(p)),
      values: SPIDER_STEPS.map((p) => evaluate(prepared, key, p)),
    };
  });
}

export function contributions(keys: CorrelatableKey[], inputRanks: Map<CorrelatableKey, Float64Array>, outputRanks: Float64Array): RankContribution[] {
  const ranks = keys.map((key) => ({ key, rank: pearson(inputRanks.get(key)!, outputRanks) }));
  const total = ranks.reduce((sum, entry) => sum + entry.rank * entry.rank, 0);
  return ranks
    .map((entry) => ({ ...entry, share: total > 0 ? (Math.sign(entry.rank) * 100 * entry.rank * entry.rank) / total : 0 }))
    .sort((a, b) => Math.abs(b.share) - Math.abs(a.share));
}
