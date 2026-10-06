import {
  FIXTURES,
  INPUT_NAMES_IN_TEXT,
  UNITS,
  evaluateFixture,
  formatCount,
  formatNumber,
  formatPercent,
  outputUnitFor,
  type Band,
  type Check,
  type CorrelatableKey,
  type Fixture,
  type RuleId,
  type RunFailure,
  type RunResult,
  type Statistic,
  type Verdict,
} from "@poros/engine";
import { SHORT_IN_TEXT, SHORT_NAMES } from "./labels";

export type TierFilter = "all" | 1 | 2 | 4;

export const TIERS: readonly { id: TierFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: 1, label: "Exact answers" },
  { id: 2, label: "Reference" },
  { id: 4, label: "Published" },
];

export const SOURCES: Readonly<Record<string, { label: string; href?: string }>> = {
  "T1-FIXED": { label: "Hand calculation" },
  "T1-LOGN": { label: "Closed form: a product of independent lognormals is lognormal" },
  "T1-UNIF": { label: "Stanko compendium, NTNU", href: "https://www.researchgate.net/publication/340412472" },
  "T1-CORR": { label: "Targets entered in the demo case" },
  "T2-ORIG": { label: "The original EG556N app, 5,000 runs" },
  "T2-DEMO": { label: "Independent NumPy and SciPy reference in the repository" },
  "T4-SIEMEK": { label: "Siemek and Nagy (2004), Acta Montanistica Slovaca", href: "https://actamont.fberg.tuke.sk/pdf/2004/n3/35siemek.pdf" },
  "T4-SIEMEK-FIXED": { label: "Siemek and Nagy (2004), Acta Montanistica Slovaca", href: "https://actamont.fberg.tuke.sk/pdf/2004/n3/35siemek.pdf" },
  "T4-THANDER": { label: "Thander, Sircar and Karmakar (2014), IJLTEMAS 3(4)", href: "https://www.ijltemas.in/DigitalLibrary/Vol.3Issue4/30-47.pdf" },
  "T4-KOSOVA": { label: "Kosova et al. (2015), Kuçova field, Albania", href: "https://biozoojournals.ro/oscsn/cont/31_2/03_Kosova.pdf" },
};

export const NOTES: Readonly<Record<string, string[]>> = {
  "T1-FIXED": ["Every input is fixed, so every run returns the same volume and the hand calculation must match to 1e-9."],
  "T1-LOGN": [
    "Area, thickness, net-to-gross and porosity are lognormal; water saturation and Boi are fixed, so STOIIP is lognormal with exact percentiles.",
    "Exact checks use the engine's own 99.9% interval, so they tighten as the run count grows.",
  ],
  "T1-UNIF": [
    "Stanko's rock volume of 2,000 to 2,500 MMbbl becomes an area of 317.975 to 397.468 km² with 1 m thickness, and net-to-gross is fixed at 1.",
    "The mean of a product of independent uniforms has a closed form; the check uses the mean's 99.9% interval.",
  ],
  "T1-CORR": ["Iman-Conover reordering must reach every rank target within 0.01 at 100,000 runs."],
  "T2-ORIG": [
    "The original app's normal inputs now run inside physical limits, so Boi stays at 1.00 or above and the truncation warning fires.",
    "The ±3% band allows for the original's 5,000-run noise and for that change.",
  ],
  "T2-DEMO": ["The demo case against the independent NumPy reference, which shares no code with the engine."],
  "T4-SIEMEK": [
    "Siemek's hydrocarbon volume, corrected from 10⁸ to 10⁹ m³, becomes an area of 1,800 to 2,200 km² with 1 m thickness, and the condensate FVF of 11.35 to 25.26 is entered as Boi.",
    "The ±3% band allows for the paper's three significant figures and unstated run count.",
  ],
  "T4-SIEMEK-FIXED": [
    "The same mapping as T4-SIEMEK with the FVF held fixed.",
    "The ±3% band allows for the paper's three significant figures and unstated run count.",
  ],
  "T4-THANDER": [
    "Every input is triangular, as published, except net-to-gross: the paper has no net-to-gross term, so it is fixed at 1.",
    "The bands allow for the paper's 10,000 runs: ±1% on the mean and ±3% on percentiles.",
  ],
  "T4-KOSOVA": [
    "Oil saturation converts to water saturation by mirroring the triangle: So of 0.50, 0.75 and 0.88 becomes Sw of 0.12, 0.25 and 0.50. Net-to-gross is fixed at 1.",
    "Kosova describes heavy oil of 14 to 22 °API, which is 0.92 to 0.97 t/m³, yet enters density as 0.50 to 0.95 t/m³. A quarter of those draws fall below 0.70, so the density warning fires, as expected.",
    "The ±5% band allows for published percentiles read from a fitted lognormal.",
  ],
};

export function statisticLabel(statistic: Statistic): string {
  if (statistic.startsWith("rank:")) {
    const [, a, b] = statistic.split(":") as [string, CorrelatableKey, CorrelatableKey];
    return `${SHORT_NAMES[a]} with ${SHORT_IN_TEXT[b]}`;
  }
  return statistic === "mean" ? "Mean" : statistic.toUpperCase();
}

export function bandText(band: Band): string {
  switch (band.kind) {
    case "relative":
      return band.tolerance < 1e-6 ? `${band.tolerance.toExponential(0).replace("e-", "e−")} relative` : `±${formatPercent(band.tolerance)}`;
    case "absolute":
      return `±${formatCount(band.tolerance)}`;
    case "interval":
      return "99.9% interval";
  }
}

export function fixtureUnit(fixture: Fixture): string {
  if (fixture.checks.every((check) => check.statistic.startsWith("rank:"))) return "rank correlation";
  return UNITS[outputUnitFor(fixture.case.units.preset, fixture.case.units.output)].label;
}

export function runsText(fixture: Fixture): string {
  return `${formatCount(fixture.case.simulation.runs)} runs`;
}

export function expectedVerdict(fixture: Fixture): Exclude<Verdict, "FAIL"> {
  return fixture.checks.some((check) => check.expectedVerdict === "DISAGREES WITH PUBLICATION") ? "DISAGREES WITH PUBLICATION" : "PASS";
}

export type CheckView = Check & { engine: number; difference: number; verdict: Verdict; band: Band; low: number; high: number };

export type FixtureView = {
  id: string;
  verdict: Verdict;
  checks: CheckView[];
  warnings: RuleId[];
  matches: boolean;
  error: string | null;
};

export function viewFixture(fixture: Fixture, outcome: RunResult | RunFailure): FixtureView {
  const result = outcome.ok ? outcome : null;
  const evaluated = evaluateFixture(fixture, result);
  const checks = evaluated.checks.map((check): CheckView => {
    let low = check.expected;
    let high = check.expected;
    if (check.band.kind === "relative") {
      low = check.expected - check.band.tolerance * Math.abs(check.expected);
      high = check.expected + check.band.tolerance * Math.abs(check.expected);
    } else if (check.band.kind === "absolute") {
      low = check.expected - check.band.tolerance;
      high = check.expected + check.band.tolerance;
    } else if (result) {
      [low, high] = result.summary.intervals[check.statistic as "p90" | "p50" | "p10" | "mean"];
    }
    return { ...check, low, high };
  });
  const expectedWarnings = fixture.expectedWarnings ?? [];
  const matches =
    checks.length === fixture.checks.length &&
    checks.every((check) => check.verdict === check.expectedVerdict) &&
    expectedWarnings.every((rule) => evaluated.warnings.includes(rule));
  return {
    id: fixture.id,
    verdict: evaluated.verdict,
    checks,
    warnings: evaluated.warnings,
    matches,
    error: outcome.ok ? null : (outcome.errors[0]?.text ?? "The case did not run."),
  };
}

export function verdictLabel(verdict: Verdict): string {
  return verdict === "PASS" ? "Pass" : verdict === "FAIL" ? "Fail" : "Disagrees with publication";
}

export function warningText(rule: RuleId): string {
  switch (rule) {
    case "truncation":
      return "truncation warning";
    case "density-range":
      return "density warning";
    default:
      return `${rule.replace(/-/g, " ")} warning`;
  }
}

export function tierCount(tier: TierFilter): number {
  return tier === "all" ? FIXTURES.length : FIXTURES.filter((fixture) => fixture.tier === tier).length;
}

export function totals(views: FixtureView[]) {
  const checks = views.flatMap((view) => view.checks);
  return {
    fixtures: views.length,
    matching: views.filter((view) => view.matches).length,
    checks: checks.length,
    pass: checks.filter((check) => check.verdict === "PASS").length,
    disagree: checks.filter((check) => check.verdict === "DISAGREES WITH PUBLICATION").length,
    fail: checks.filter((check) => check.verdict === "FAIL").length,
  };
}

export function inputNames(keys: CorrelatableKey[]): string {
  return keys.map((key) => INPUT_NAMES_IN_TEXT[key]).join(", ");
}
