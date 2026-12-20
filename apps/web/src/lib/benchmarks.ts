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

export type PageGroup = { id: string; question: string; fixtures: string[]; more?: { heading: string; fixtures: string[] } };

export const PAGE_GROUPS: readonly PageGroup[] = [
  {
    id: "published",
    question: "Does it reproduce real estimates?",
    fixtures: ["T4-STATOIL93", "T4-KOSOVA"],
    more: { heading: "Where the published numbers don't add up", fixtures: ["T4-SIEMEK", "T4-THANDER"] },
  },
  { id: "independent", question: "Does an independent check agree?", fixtures: ["T2-VOLVE"] },
  { id: "exact", question: "Is the maths exact?", fixtures: ["T1-FIXED", "T1-LOGN", "T1-UNIF", "T1-CORR"] },
];

export function groupFixtureIds(group: PageGroup): string[] {
  return [...group.fixtures, ...(group.more?.fixtures ?? [])];
}

function fixtureById(id: string): Fixture {
  const fixture = FIXTURES.find((entry) => entry.id === id);
  if (!fixture) throw new Error(`No benchmark fixture ${id}.`);
  return fixture;
}

export const PAGE_FIXTURES: readonly Fixture[] = PAGE_GROUPS.flatMap(groupFixtureIds).map(fixtureById);

export const CODE_ONLY_FIXTURES: readonly Fixture[] = FIXTURES.filter((fixture) => !PAGE_FIXTURES.includes(fixture));

export const TITLES: Readonly<Record<string, string>> = {
  "T1-FIXED": "Every input fixed",
  "T1-LOGN": "Every input lognormal",
  "T1-UNIF": "Every input uniform",
  "T1-CORR": "Correlations come out as entered",
  "T2-ORIG": "The first version's inputs, with limits applied",
  "T2-COURSE": "The course case, checked in Python",
  "T2-VOLVE": "The Volve case, checked in Python",
  "T4-SIEMEK": "A gas-condensate field",
  "T4-THANDER": "A worked oil-in-place example",
  "T4-KOSOVA": "The Kuçova oil field, Albania",
  "T4-STATOIL93": "Statoil's own 1993 estimate for Volve",
};

export const SUMMARIES: Readonly<Record<string, string>> = {
  "T1-FIXED": "With every input fixed there is no uncertainty, so the answer is plain multiplication. Poros has to match it to within one part in a billion.",
  "T1-LOGN":
    "Multiply lognormal quantities and the result is lognormal too, so a formula gives its exact P90, P50, P10 and mean. Poros has to land within the spread that random sampling alone explains.",
  "T1-UNIF":
    "A worked example from a teaching compendium at NTNU, the Norwegian university. With independent inputs, the average of a product is the product of the averages, so the exact mean is known.",
  "T1-CORR":
    "Three pairs of inputs are asked to move together, such as porosity and water saturation in opposite directions at −0.5. The runs have to show each target to within 0.01.",
  "T2-ORIG": "The inputs of the app Poros was rebuilt from, run inside today's physical limits.",
  "T2-COURSE": "The course case Poros began with, run by Poros and by the separate Python implementation.",
  "T2-VOLVE":
    "The Volve case from the workspace, run by Poros and by a separate implementation written in Python. They share no code, so a mistake in either would show as a gap between them. They have to agree within 1%.",
  "T4-SIEMEK": "A published study of a gas-condensate field, with every input given in the paper.",
  "T4-THANDER": "A published worked example of oil in place, with triangular inputs.",
  "T4-KOSOVA": "A heavy-oil field in Albania. The paper gives its inputs and its P90, P50 and P10 in tonnes.",
  "T4-STATOIL93":
    "In 1993, before any appraisal wells, Statoil estimated the field from its discovery well alone, assuming oil only down to 2,945\u00a0m. Poros reruns that estimate from the report's own inputs. Later wells found the oil goes deeper, to about 3,120\u00a0m, which is why today's figure is higher.",
};

export const SOURCES: Readonly<Record<string, { label: string; href?: string }>> = {
  "T1-FIXED": { label: "Hand calculation" },
  "T1-LOGN": { label: "Closed form: a product of independent lognormals is lognormal" },
  "T1-UNIF": { label: "Stanko compendium, NTNU", href: "https://www.researchgate.net/publication/340412472" },
  "T1-CORR": { label: "Targets from the course case Poros began with" },
  "T2-ORIG": { label: "The first version of the calculator, 5,000 runs" },
  "T2-COURSE": { label: "A separate Python implementation, with NumPy and SciPy, in the repository" },
  "T2-VOLVE": { label: "A separate Python implementation, with NumPy and SciPy, in the repository" },
  "T4-SIEMEK": { label: "Siemek and Nagy (2004), Acta Montanistica Slovaca", href: "https://actamont.tuke.sk/pdf/2004/n3/35siemek.pdf" },
  "T4-THANDER": { label: "Thander, Sircar and Karmakar (2014), IJLTEMAS 3(4)", href: "https://www.ijltemas.in/DigitalLibrary/Vol.3Issue4/30-47.pdf" },
  "T4-KOSOVA": {
    label: "Kosova et al. (2015), Oltenia, Studii şi Comunicări, Ştiinţele Naturii 31(2)",
    href: "https://biozoojournals.ro/oscsn/cont/31_2/03_Kosova.pdf",
  },
  "T4-STATOIL93": {
    label: "Statoil (1993), discovery evaluation report for well 15/9-19 SR, table 10.1, in Equinor's Volve data set",
    href: "https://www.equinor.com/energy/volve-data-sharing",
  },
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
    "The first version's normal inputs now run inside physical limits, so Boi stays at 1.00 or above and the truncation warning fires.",
    "The ±3% band allows for the first version's 5,000-run noise and for that change.",
  ],
  "T2-COURSE": ["The course case against the separate Python implementation, which shares no code with the engine."],
  "T2-VOLVE": [
    "The Volve case the workspace opens on, against the same separate Python implementation. Its inputs and sources are on the Methods page.",
    "Both run 200,000 Latin Hypercube trials from the same inputs but draw their own random numbers, so they agree closely without matching digit for digit.",
  ],
  "T4-SIEMEK": [
    "Siemek's hydrocarbon volume, corrected from 10⁸ to 10⁹ m³, becomes an area of 1,800 to 2,200 km² with 1 m thickness, and the condensate FVF of 11.35 to 25.26 is entered as Boi.",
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
  "T4-STATOIL93": [
    "Statoil entered rock volume directly: 36.1, 91.2 and 121.9 million m³, for oil down to 2,882, 2,945 and 2,950 m. Here it is entered as area at a fixed 27 m, which gives the same rock volume.",
    "Most likely values are the report's unrounded well means: net-to-gross 0.924, porosity 0.226 and water saturation 0.11. Formation volume factor is 1.50 ± 0.05, as the report states.",
    "The bands match those for the other published Monte Carlo studies: ±1% on the mean and ±3% on percentiles.",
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

export function shortVerdictLabel(verdict: Verdict): string {
  return verdict === "PASS" ? "Pass" : verdict === "FAIL" ? "Fail" : "Disagrees";
}

export function expectedLabel(fixture: Fixture): string {
  if (fixture.checks.every((check) => check.statistic.startsWith("rank:"))) return "Target";
  switch (fixture.checks[0].basis) {
    case "published":
      return "Published";
    case "reference":
      return "Python";
    case "original":
      return "First version";
    case "exact":
      return "Exact";
  }
}

export function allowedText(band: Band): string {
  if (band.kind === "interval") return "sampling spread";
  if (band.kind === "relative" && band.tolerance < 1e-6) return "1 in a billion";
  return bandText(band);
}

export function differenceText(check: Pick<CheckView, "statistic" | "engine" | "expected" | "difference">): string {
  if (check.statistic.startsWith("rank:")) {
    const gap = check.engine - check.expected;
    return Math.abs(gap) < 0.0005 ? "0.000" : `${gap > 0 ? "+" : "−"}${Math.abs(gap).toFixed(3)}`;
  }
  if (Math.abs(check.difference) < 0.00005) return "0.0%";
  return `${check.difference > 0 ? "+" : "−"}${formatPercent(Math.abs(check.difference))}`;
}

export function outcomeText(view: FixtureView): string {
  const n = view.checks.length;
  const fail = view.checks.filter((check) => check.verdict === "FAIL").length;
  const disagree = view.checks.filter((check) => check.verdict === "DISAGREES WITH PUBLICATION").length;
  if (view.error || n === 0) return "Did not run";
  if (fail > 0) return `${fail} of ${n} ${fail === 1 ? "fails" : "fail"}`;
  if (disagree > 0) return `${disagree} of ${n} ${disagree === 1 ? "disagrees" : "disagree"}`;
  return n === 1 ? "Passes" : `All ${n} pass`;
}

export function warningSentence(rule: RuleId, fired: boolean): string {
  const name = warningText(rule);
  if (!fired) return `${name.charAt(0).toUpperCase()}${name.slice(1)} did not fire, though it should.`;
  switch (rule) {
    case "density-range":
      return "Poros also warns that some of the paper's oil densities are implausible, as it should.";
    case "truncation":
      return "Poros also warns that part of an input falls outside its physical limits, as it should.";
    default:
      return `${name.charAt(0).toUpperCase()}${name.slice(1)} fired, as expected.`;
  }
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
