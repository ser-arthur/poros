import { UNITS, VOLVE_CASE, formatCount, formatNumber, runCase, type RunResult } from "@poros/engine";
import { PAGE_FIXTURES } from "./benchmarks";
import { countWord } from "./number";

export { countWord };
import { SAMPLING_NAMES } from "./labels";
import { VOLVE_REFERENCES } from "./volve";

export type LandingPoint = { x: number; y: number };

export type LandingData = {
  name: string;
  unit: string;
  runs: string;
  sampling: string;
  stats: { key: "p90" | "p50" | "p10"; label: string; value: number; text: string }[];
  curve: LandingPoint[];
  upper: number;
  references: { key: "directorate" | "operatorModel"; label: string; value: number; text: string; chance: number }[];
  directorateChance: number;
  operatorChance: number;
  fixtures: number;
  checks: number;
  studies: number;
};

function chanceAbove(values: Float64Array, limit: number): number {
  let above = 0;
  for (const value of values) if (value > limit) above++;
  return above / values.length;
}

export function landingData(): LandingData {
  const outcome = runCase(VOLVE_CASE);
  if (!outcome.ok) throw new Error("The Volve case did not run.");
  const result: RunResult = outcome;
  const { value, probability } = result.exceedance;
  const curve: LandingPoint[] = [];
  for (let i = 0; i < value.length; i += 5) curve.push({ x: value[i], y: probability[i] });
  const upper = Math.ceil((value[Math.round(0.995 * (value.length - 1))] * 1.04) / 5) * 5;
  const studies = new Set(PAGE_FIXTURES.filter((fixture) => fixture.tier === 4).map((fixture) => fixture.source)).size;
  return {
    name: result.name,
    unit: UNITS[result.unit].label,
    runs: formatCount(result.runs),
    sampling: SAMPLING_NAMES[result.sampling],
    stats: (["p90", "p50", "p10"] as const).map((key) => ({
      key,
      label: key.toUpperCase(),
      value: result.summary[key],
      text: formatNumber(result.summary[key]),
    })),
    curve,
    upper,
    references: [
      {
        key: "directorate",
        label: "Directorate",
        value: VOLVE_REFERENCES.directorate,
        text: VOLVE_REFERENCES.directorate.toFixed(2),
        chance: chanceAbove(result.values, VOLVE_REFERENCES.directorate),
      },
      {
        key: "operatorModel",
        label: "Operator's model",
        value: VOLVE_REFERENCES.operatorModel,
        text: VOLVE_REFERENCES.operatorModel.toFixed(2),
        chance: chanceAbove(result.values, VOLVE_REFERENCES.operatorModel),
      },
    ],
    directorateChance: Math.round(chanceAbove(result.values, VOLVE_REFERENCES.directorate) * 100),
    operatorChance: Math.round(chanceAbove(result.values, VOLVE_REFERENCES.operatorModel) * 100),
    fixtures: PAGE_FIXTURES.length,
    checks: PAGE_FIXTURES.reduce((total, fixture) => total + fixture.checks.length, 0),
    studies,
  };
}
