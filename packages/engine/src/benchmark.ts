import data from "./fixtures/benchmarks.json";
import { runCase, type RunResult } from "./run";
import type { Case, CorrelatableKey, RuleId } from "./types";

export type Verdict = "PASS" | "FAIL" | "DISAGREES WITH PUBLICATION";
export type Basis = "exact" | "original" | "reference" | "published";
export type Band = { kind: "relative"; tolerance: number } | { kind: "absolute"; tolerance: number } | { kind: "interval" };
export type Statistic = "p90" | "p50" | "p10" | "mean" | `rank:${CorrelatableKey}:${CorrelatableKey}`;

export type Check = {
  statistic: Statistic;
  expected: number;
  band: Band;
  basis: Basis;
  expectedVerdict: Exclude<Verdict, "FAIL">;
  reference: number;
  evidence?: string;
};

export type Fixture = {
  id: string;
  tier: 1 | 2 | 4;
  title: string;
  source: string;
  case: Case;
  checks: Check[];
  expectedWarnings?: RuleId[];
};

export type CheckResult = Check & { engine: number; difference: number; verdict: Verdict };

export type FixtureResult = {
  id: string;
  verdict: Verdict;
  checks: CheckResult[];
  warnings: RuleId[];
  result: RunResult | null;
};

export const FIXTURES = data as unknown as Fixture[];

export function statisticOf(result: RunResult, statistic: Statistic): number {
  if (statistic.startsWith("rank:")) {
    const [, a, b] = statistic.split(":");
    const pair = result.correlations.find((entry) => (entry.a === a && entry.b === b) || (entry.a === b && entry.b === a));
    return pair ? pair.achieved : Number.NaN;
  }
  return result.summary[statistic as "p90" | "p50" | "p10" | "mean"];
}

export function withinBand(value: number, expected: number, band: Band, result: RunResult, statistic: Statistic): boolean {
  if (!Number.isFinite(value)) return false;
  switch (band.kind) {
    case "relative":
      return Math.abs(value - expected) <= band.tolerance * Math.abs(expected);
    case "absolute":
      return Math.abs(value - expected) <= band.tolerance;
    case "interval": {
      const [low, high] = result.summary.intervals[statistic as "p90" | "p50" | "p10" | "mean"];
      return low <= expected && expected <= high;
    }
  }
}

export function judge(check: Check, result: RunResult): CheckResult {
  const engine = statisticOf(result, check.statistic);
  const difference = check.expected === 0 ? engine : (engine - check.expected) / Math.abs(check.expected);
  let verdict: Verdict = "FAIL";
  if (withinBand(engine, check.expected, check.band, result, check.statistic)) {
    verdict = "PASS";
  } else if (
    check.basis === "published" &&
    check.evidence &&
    !withinBand(check.reference, check.expected, check.band, result, check.statistic) &&
    withinBand(engine, check.reference, check.band, result, check.statistic)
  ) {
    verdict = "DISAGREES WITH PUBLICATION";
  }
  return { ...check, engine, difference, verdict };
}

export function evaluateFixture(fixture: Fixture, result: RunResult | null): FixtureResult {
  if (!result || fixture.checks.length === 0) {
    return { id: fixture.id, verdict: "FAIL", checks: [], warnings: [], result };
  }
  const checks = fixture.checks.map((check) => judge(check, result));
  const verdicts = new Set(checks.map((check) => check.verdict));
  const verdict: Verdict = verdicts.has("FAIL") ? "FAIL" : verdicts.has("DISAGREES WITH PUBLICATION") ? "DISAGREES WITH PUBLICATION" : "PASS";
  return { id: fixture.id, verdict, checks, warnings: result.warnings.map((warning) => warning.rule), result };
}

export function runFixture(fixture: Fixture): FixtureResult {
  const outcome = runCase(fixture.case);
  return evaluateFixture(fixture, outcome.ok ? outcome : null);
}

export function runBenchmarks(fixtures: Fixture[] = FIXTURES): FixtureResult[] {
  return fixtures.map(runFixture);
}
