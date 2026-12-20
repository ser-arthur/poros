import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BARRELS_PER_CUBIC_METRE,
  DENSITY_RANGE,
  DENSITY_WARNING,
  FIXTURES,
  MAX_RUNS,
  MIN_RUNS,
  P50_WARNING,
  PRESETS,
  SETTLED_TOLERANCE,
  SPIDER_STEPS,
  TRUNCATION_WARNING,
  VOLVE_CASE,
  checkpoints,
  formatNumber,
  formatPercent,
  runCase,
  validateCase,
  type Case,
  type CorrelatableKey,
  type Fixture,
  type RunResult,
} from "@poros/engine";
import { CODE_ONLY_FIXTURES, PAGE_FIXTURES, allowedText, differenceText, expectedLabel, shortVerdictLabel, statisticLabel, viewFixture } from "../src/lib/benchmarks";
import { DIST_LABELS } from "../src/lib/case-state";
import { LIVE_DELAY_MS, LIVE_RUN_LIMIT } from "../src/lib/use-engine";
import { VOLVE_REFERENCES, volveRows } from "../src/lib/volve";

const root = resolve(process.cwd(), "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const readme = read("README.md");
const method = read("docs/how-it-works.md");
const benchmarks = read("docs/benchmarks.md");

const volve = runCase(VOLVE_CASE) as RunResult;
const views = FIXTURES.map((fixture) => ({ fixture, view: viewFixture(fixture, runCase(fixture.case)) }));
const viewOf = (id: string) => views.find(({ fixture }) => fixture.id === id)!.view;
const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
const runsBeyond = (limit: number) => volve.values.filter((value) => value > limit).length / volve.runs;

export function benchmarkTable(fixture: Fixture): string {
  const ranks = fixture.checks.every((check) => check.statistic.startsWith("rank:"));
  return [
    row(ranks ? "Pair" : "Check", expectedLabel(fixture), "Poros", "Difference", "Allowed", "Result"),
    "|---|---|---|---|---|---|",
    ...viewOf(fixture.id).checks.map((check) =>
      row(
        statisticLabel(check.statistic),
        formatNumber(check.expected),
        formatNumber(check.engine),
        differenceText(check),
        allowedText(check.band),
        shortVerdictLabel(check.verdict),
      ),
    ),
  ].join("\n");
}

describe("the README and the documents state what the engine gives", () => {
  it("the Volve result, its settling and what drives it", () => {
    const { p90, p50, p10 } = volve.summary;
    expect(readme).toContain(row("P90, the low case", "A 90% chance that the true volume is at least this large", formatNumber(p90)));
    expect(readme).toContain(row("P50, the middle case", "An even chance of more or less", formatNumber(p50)));
    expect(readme).toContain(row("P10, the high case", "A 10% chance that the true volume is at least this large", formatNumber(p10)));
    expect(volve.runs).toBe(200_000);
    expect(readme).toContain("The Volve case uses 200,000 runs.");
    expect(volve.settled.settled).toBe(true);
    expect(readme).toContain(`The widest for Volve is ±${formatPercent(volve.settled.widest)}.`);
    const shares = Object.fromEntries(volve.sensitivity.contributions.map((entry) => [entry.key, entry.share / 100]));
    const [thickness, area, porosity] = [shares.grossThickness!, shares.area!, shares.porosity!].map(formatPercent);
    expect(readme).toContain(`Gross thickness and area make most of the range: ${thickness} and ${area} of the variance in the results.`);
    expect(method).toContain(`gross thickness takes ${thickness}, area ${area} and porosity ${porosity}.`);
    const others = volve.sensitivity.contributions.slice(2).reduce((sum, entry) => sum + Math.abs(entry.share), 0);
    expect(others).toBeLessThan(volve.sensitivity.contributions[1]!.share);
  });

  it("the shortcut that multiplies every low value, and every high one", () => {
    const at = (high: boolean) => {
      const value = (key: CorrelatableKey, up: boolean) => volve.inputs[key]!.effective[up ? "p10" : "p90"];
      const rock = value("area", high) * value("grossThickness", high) * value("ntg", high);
      return (rock * value("porosity", high) * (1 - value("sw", !high))) / value("boi", !high);
    };
    expect(readme).toContain(`For Volve that gives ${formatNumber(at(false))} million Sm³`);
    expect(readme).toContain(`only ${((1 - runsBeyond(at(false))) * 100).toFixed(1)}% of Poros's runs fall below it`);
    expect(readme).toContain(`a high case of ${formatNumber(at(true))}, and only ${(runsBeyond(at(true)) * 100).toFixed(1)}% of runs exceed that`);
  });

  it("the official figure, the operator's model and the 1993 estimate", () => {
    const { directorate, operatorModel } = VOLVE_REFERENCES;
    expect(readme).toContain(`The Norwegian Offshore Directorate lists ${directorate.toFixed(2)} million Sm³`);
    expect(readme).toContain(`That falls between the P50 and the P10, and ${Math.round(runsBeyond(directorate) * 100)}% of runs exceed it.`);
    expect(directorate).toBeGreaterThan(volve.summary.p50);
    expect(directorate).toBeLessThan(volve.summary.p10);
    expect(readme).toContain(`holds ${operatorModel.toFixed(2)} million Sm³, above the P10, and ${Math.round(runsBeyond(operatorModel) * 100)}% of runs exceed it.`);
    expect(operatorModel).toBeGreaterThan(volve.summary.p10);
    const statoil = viewOf("T4-STATOIL93").checks.find((check) => check.statistic === "p10")!.expected;
    expect(statoil).toBeLessThan(directorate);
    expect(readme).toContain(`Statoil's high case for the field was ${statoil.toFixed(2)} million Sm³`);
  });

  it("the Volve inputs and the basis of each", () => {
    const { area, grossThickness, ntg, porosity, sw, boi } = VOLVE_CASE.inputs;
    expect(area.dist).toEqual({ type: "lognormal", p90: 4.5, p50: 5.2, p10: 6 });
    expect(readme).toContain("| 4.5 to 6.0 km², middle value 5.2 |");
    const ranges = [
      { input: grossThickness, digits: 0, unit: " m" },
      { input: ntg, digits: 2, unit: "" },
      { input: porosity, digits: 2, unit: "" },
      { input: sw, digits: 2, unit: "" },
      { input: boi, digits: 2, unit: "" },
    ];
    for (const { input, digits, unit } of ranges) {
      if (input.dist.type !== "pert") throw new Error("The other five inputs are PERT.");
      const { min, mode, max } = input.dist;
      expect(readme).toContain(`| ${min.toFixed(digits)} to ${max.toFixed(digits)}${unit}, most likely ${mode.toFixed(digits)} |`);
      expect(method).toContain(`| PERT | ${[min, mode, max].map(formatNumber).join(", ")}${unit} |`);
    }
    const rows = volveRows();
    expect(rows).toHaveLength(7);
    for (const entry of rows) expect(method).toContain(`| ${entry.basis} |`);
    expect(VOLVE_CASE.correlations).toEqual([{ a: "porosity", b: "sw", spearman: -0.38 }]);
    expect(readme).toContain("a rank correlation of −0.38");
  });

  it("the effect of taking in the discovery well's water saturation", () => {
    const wider = structuredClone(VOLVE_CASE) as Case;
    wider.inputs.sw.dist = { type: "pert", min: 0.11, mode: 0.18, max: 0.2 };
    const result = runCase(wider) as RunResult;
    expect(method).toContain(
      `Taking 0.11 in as the minimum would raise the P50 from ${formatNumber(volve.summary.p50)} to ${formatNumber(result.summary.p50)} million Sm³.`,
    );
  });

  it("every benchmark check, with its figures and its reason", () => {
    let checks = 0;
    for (const { fixture, view } of views) {
      expect(benchmarks, fixture.id).toContain(`### ${fixture.id}: `);
      expect(benchmarks, fixture.id).toContain(benchmarkTable(fixture));
      expect(benchmarks, fixture.id).toContain(`${fixture.case.simulation.runs.toLocaleString("en-GB")} runs`);
      for (const check of view.checks) if (check.evidence) expect(benchmarks).toContain(check.evidence);
      const pass = view.checks.filter((check) => check.verdict === "PASS").length;
      const pattern = new RegExp(`^\\| ${fixture.id} \\| [^|]+ \\| ${pass} of ${view.checks.length} pass(es)? \\|$`, "m");
      expect(readme, fixture.id).toMatch(pattern);
      checks += view.checks.length;
    }
    expect(views).toHaveLength(11);
    expect(checks).toBe(31);
  });

  it("the counts of tests and checks", () => {
    const all = views.flatMap(({ view }) => view.checks);
    const passing = (tier: number[]) => views.filter(({ fixture }) => tier.includes(fixture.tier)).flatMap(({ view }) => view.checks);
    expect(all.filter((check) => check.verdict === "PASS")).toHaveLength(27);
    expect(all.filter((check) => check.verdict === "DISAGREES WITH PUBLICATION")).toHaveLength(4);
    expect(benchmarks).toContain("Between them they make 31 checks: 27 pass, and four disagree with a published figure.");
    expect(readme).toContain("Eleven tests check it, with 31 checks between them, in four groups.");
    expect(passing([1])).toHaveLength(10);
    expect(passing([1]).every((check) => check.verdict === "PASS")).toBe(true);
    expect(readme).toContain("Poros matches all ten of these checks.");
    expect(passing([4])).toHaveLength(12);
    expect(passing([4]).filter((check) => check.verdict === "PASS")).toHaveLength(8);
    expect(readme).toContain("Eight of the twelve checks pass.");
    expect(PAGE_FIXTURES).toHaveLength(9);
    expect(readme).toContain("Nine of the eleven tests rerun in the browser");
    expect(CODE_ONLY_FIXTURES.map((fixture) => fixture.id).sort()).toEqual(["T2-COURSE", "T2-ORIG"]);
  });

  it("how closely the Python implementation agrees", () => {
    const widest = (id: string) => Math.max(...viewOf(id).checks.map((check) => Math.abs(check.difference)));
    expect(readme).toContain("On the Volve case the two agree to within 0.21% on the P90, P50 and P10.");
    expect(widest("T2-VOLVE")).toBeLessThan(0.0021);
    expect(widest("T2-COURSE")).toBeLessThan(0.0021);
  });

  it("the limits and settings of the engine and the app", () => {
    const count = (value: number) => value.toLocaleString("en-GB");
    const percent = (share: number) => `${share * 100}%`;
    const statements = [
      `for ${count(MIN_RUNS)} to ${count(MAX_RUNS)} runs.`,
      `A warning appears when more than ${percent(TRUNCATION_WARNING)} of a distribution lies outside its limits.`,
      `| Truncation | More than ${percent(TRUNCATION_WARNING)} of a distribution lies outside its limits |`,
      `a warning appears when it sits more than ${percent(P50_WARNING)} from the fitted middle value.`,
      `| P50 mismatch | An entered P50 sits more than ${percent(P50_WARNING)} from the fitted middle value |`,
      `| Not settled | An interval is wider than ±${percent(SETTLED_TOLERANCE)} |`,
      `More than ${percent(DENSITY_WARNING)} of the oil density lies outside ${DENSITY_RANGE.map((density) => (density / 1000).toFixed(2)).join(" to ")} t/m³`,
      `recomputes the percentiles at ${checkpoints(MAX_RUNS).length} points along the run`,
      `Up to ${count(LIVE_RUN_LIMIT)} runs, the result updates ${LIVE_DELAY_MS} milliseconds after the last edit.`,
    ];
    for (const statement of statements) expect(method).toContain(statement);
    expect(SPIDER_STEPS).toHaveLength(9);
    expect(method).toContain("steps one input through its range in nine steps");
    const presets = Object.values(PRESETS).map((preset) => preset.label);
    expect(presets).toHaveLength(5);
    expect(method).toContain(`There are five unit presets: ${presets.slice(0, -1).join(", ")} and ${presets.at(-1)}.`);
    const shapes = Object.values(DIST_LABELS);
    expect(shapes).toHaveLength(7);
    for (const shape of shapes) expect(method).toMatch(new RegExp(`^\\| ${shape} \\|`, "m"));
  });

  it("every rule that stops a run or gives a warning", () => {
    const rowsUnder = (heading: string) => method.split(heading)[1]!.split("\n\n")[0]!.trim().split("\n").slice(1);
    const source = read("packages/engine/src/validate.ts") + read("packages/engine/src/run.ts");
    const rules = (kind: RegExp) => new Set([...source.matchAll(kind)].map(([, rule]) => rule));
    expect(rules(/out\.error\(\s*"([a-z0-9-]+)"/g).size).toBe(8);
    expect(rowsUnder("| Rule | Stops the run when |")).toHaveLength(8);
    expect(rules(/(?:out\.warn\(|severity: "warning",\s*rule:)\s*"([a-z0-9-]+)"/g).size).toBe(5);
    expect(rowsUnder("| Rule | Warns when |")).toHaveLength(5);
  });

  it("the units and the cases it describes", () => {
    expect(method).toContain(`One cubic metre is ${BARRELS_PER_CUBIC_METRE.toFixed(6)} barrels.`);
    expect(validateCase(VOLVE_CASE).warnings).toEqual([]);
    expect(viewOf("T4-KOSOVA").warnings).toContain("density-range");
    expect(viewOf("T2-ORIG").warnings).toContain("truncation");
  });

  it("links that lead somewhere", () => {
    const anchors = (text: string) =>
      [...text.matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title!
          .toLowerCase()
          .replace(/[^\p{L}\p{N} -]/gu, "")
          .replace(/ /g, "-"),
      );
    const documents: [string, string][] = [
      ["README.md", readme],
      ["docs/how-it-works.md", method],
      ["docs/benchmarks.md", benchmarks],
      ["reference/README.md", read("reference/README.md")],
    ];
    let followed = 0;
    for (const [path, text] of documents) {
      for (const [, target] of text.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
        const [file, anchor] = target!.split("#");
        const found = resolve(root, path, "..", file!);
        const content = readFileSync(file ? found : resolve(root, path), "utf8");
        if (anchor) expect(anchors(content), `${path} to ${target}`).toContain(anchor);
        followed++;
      }
    }
    expect(followed).toBeGreaterThanOrEqual(10);
  });
});
