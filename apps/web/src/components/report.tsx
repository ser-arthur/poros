"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ALL_KEYS,
  DEMO_CASE,
  FIELD_LABELS,
  INPUT_NAMES,
  UNITS,
  formatCount,
  formatNumber,
  formatPercent,
  validateCase,
  type Case,
  type CorrelatableKey,
  type Input,
  type RunFailure,
  type RunResult,
} from "@poros/engine";
import { DIST_LABELS, fieldValue, fieldsOf } from "@/lib/case-state";
import { TERMS } from "@/lib/explainers";
import { SAMPLING_NAMES, pairName, provenanceLines, quantityText } from "@/lib/labels";
import { signed } from "@/lib/number";
import { workerRunner } from "@/lib/runner";
import { readCurrent } from "@/lib/scenarios";
import { caseFromHash, shareUrl } from "@/lib/share";
import { ConvergenceChart } from "./charts/convergence";
import { ExceedanceChart, HistogramChart } from "./charts/distribution";
import { InputDistributions } from "./charts/inputs";
import { ContributionChart, TornadoChart } from "./charts/sensitivity";
import { Spinner, Wordmark } from "./icons";
import { useTheme } from "./site-shell";

type State = { case: Case; source: "link" | "workspace" | "demo"; error: string | null } | null;

export function Report() {
  const [state, setState] = useState<State>(null);
  const [outcome, setOutcome] = useState<RunResult | RunFailure | null>(null);
  const [link, setLink] = useState("");
  const { theme } = useTheme();

  useEffect(() => {
    const parsed = caseFromHash(window.location.hash);
    if (parsed.kind === "case") setState({ case: parsed.value, source: "link", error: null });
    else {
      const current = readCurrent();
      setState({ case: current ?? DEMO_CASE, source: current ? "workspace" : "demo", error: parsed.kind === "error" ? parsed.message : null });
    }
  }, []);

  useEffect(() => {
    if (!state) return;
    setLink(shareUrl(state.case, { origin: window.location.origin, pathname: "/" }));
    const runner = workerRunner();
    let cancelled = false;
    runner
      .run(state.case)
      .then((result) => !cancelled && setOutcome(result))
      .catch(
        (error: Error) =>
          !cancelled &&
          setOutcome({ ok: false, engineVersion: "", errors: [{ severity: "error", rule: "simulation", field: "", text: error.message }], warnings: [] }),
      )
      .finally(() => runner.dispose());
    return () => {
      cancelled = true;
      runner.dispose();
    };
  }, [state]);

  const prepared = useMemo(() => (state ? validateCase(state.case).prepared : null), [state]);

  if (!state || !outcome) {
    return (
      <main className="report mx-auto flex min-h-[100svh] w-full max-w-[760px] flex-col gap-4 px-4 py-10" data-report="running">
        <p className="m-0 inline-flex items-center gap-2 text-ink-2" role="status">
          <Spinner />
          Running the case for the report
        </p>
      </main>
    );
  }

  const c = state.case;
  if (!outcome.ok) {
    return (
      <main className="report mx-auto flex w-full max-w-[760px] flex-col gap-4 px-4 py-10" data-report="failed">
        <h1 className="m-0 text-[24px] font-medium">{c.meta.name}</h1>
        {outcome.errors.map((error, i) => (
          <p key={i} className="message error">
            {error.text}
          </p>
        ))}
      </main>
    );
  }

  const result = outcome;
  const { summary } = result;
  const unit = UNITS[result.unit];
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="report mx-auto flex w-full max-w-[760px] flex-col gap-7 px-4 py-8" data-report="ready">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line-2 px-4 py-3">
        <p className="m-0 text-[13px] text-ink-2">
          {state.source === "link"
            ? "Report for the case in this link."
            : state.source === "workspace"
              ? "Report for the case open in your workspace."
              : "Report for the demo case."}{" "}
          Your browser&apos;s print dialogue can save it as a PDF.
        </p>
        <button type="button" className="cta" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>
      {state.error && <p className="message warning no-print">This link could not be read ({state.error}). The report shows another case instead.</p>}

      <header className="flex flex-col gap-3 border-b border-line-2 pb-5">
        <div className="flex items-center justify-between gap-4">
          <Wordmark height={14} />
          <span className="text-[12px] text-ink-3">Volumetrics report · {today}</span>
        </div>
        <h1 className="m-0 text-[26px] font-medium">{c.meta.name}</h1>
        <p className="m-0 text-[13px] text-ink-2">
          Stock-tank oil initially in place from {formatCount(result.runs)} {SAMPLING_NAMES[result.sampling]} runs, seed {result.seed}, Poros engine{" "}
          {result.engineVersion}. {unit.dimension === "mass" ? "Mass from stock-tank volumes" : "Stock-tank volumes"} at {result.standardConditions}.
        </p>
      </header>

      <section aria-labelledby="report-results" className="flex flex-col gap-3">
        <h2 id="report-results" className="m-0 text-[17px] font-medium">
          Results, {unit.label}
        </h2>
        <div className="grid grid-cols-3 overflow-hidden rounded-[12px] border border-line-2">
          {(["p90", "p50", "p10"] as const).map((key, i) => (
            <div key={key} className={`px-4 py-3 ${i < 2 ? "border-r border-line-2" : ""}`} data-report-stat={key}>
              <div className="text-[12px] text-ink-3">{key.toUpperCase()}</div>
              <div className="num mt-1 text-[24px] leading-none">{formatNumber(summary[key])}</div>
            </div>
          ))}
        </div>
        <ReportTable
          head={["Measure", "Value"]}
          rows={[
            ["Mean", `${formatNumber(summary.mean)} ${unit.label}`],
            ["Swanson's mean", `${formatNumber(summary.swanson)} ${unit.label}`],
            ["Inputs at P50", `${formatNumber(result.sensitivity.deterministic)} ${unit.label}`],
            ["P10/P90", formatNumber(summary.ratio)],
            ["Standard deviation", `${formatNumber(summary.sd)} ${unit.label}`],
            [
              "Settled",
              result.settled.settled
                ? `Yes: the widest 99.9% interval is ±${formatPercent(result.settled.widest)}`
                : `No: the widest 99.9% interval is ±${formatPercent(result.settled.widest)}`,
            ],
          ]}
        />
        <p className="m-0 text-[12.5px] text-ink-3">{TERMS.percentiles.text}</p>
      </section>

      <section aria-labelledby="report-inputs" className="flex flex-col gap-3">
        <h2 id="report-inputs" className="m-0 text-[17px] font-medium">
          Inputs
        </h2>
        <ReportTable
          head={["Input", "Distribution", "Entered", "Effective P90, P50, P10"]}
          rows={ALL_KEYS.filter((key) => c.inputs[key as keyof Case["inputs"]]).map((key) => {
            const input = c.inputs[key as keyof Case["inputs"]] as Input;
            const effective = result.inputs[key]?.effective;
            return [
              INPUT_NAMES[key],
              DIST_LABELS[input.dist.type],
              enteredText(input),
              effective ? [effective.p90, effective.p50, effective.p10].map((v) => quantityText(v, input.unit)).join(", ") : "",
            ];
          })}
        />
        <ReportTable
          head={["Correlation", "Target", "Reached"]}
          rows={
            result.correlations.length
              ? result.correlations.map((pair) => [
                  pairName(pair.a as CorrelatableKey, pair.b as CorrelatableKey),
                  signed(pair.target, 2),
                  signed(pair.achieved, 3),
                ])
              : [["None: every input is sampled independently", "", ""]]
          }
        />
      </section>

      {result.warnings.length > 0 && (
        <section aria-labelledby="report-warnings" className="flex flex-col gap-2">
          <h2 id="report-warnings" className="m-0 text-[17px] font-medium">
            Warnings
          </h2>
          {result.warnings.map((warning, i) => (
            <p key={i} className="message warning">
              {warning.text}
            </p>
          ))}
        </section>
      )}

      <section aria-labelledby="report-charts" className="flex flex-col gap-4">
        <h2 id="report-charts" className="m-0 text-[17px] font-medium">
          Charts
        </h2>
        <div className="report-chart">
          <ExceedanceChart result={result} />
        </div>
        <div className="report-chart">
          <HistogramChart result={result} />
        </div>
        <div className="report-chart">
          <TornadoChart result={result} />
        </div>
        <div className="report-chart">
          <ContributionChart result={result} />
        </div>
        <div className="report-chart">
          <InputDistributions result={result} prepared={prepared} theme={theme} />
        </div>
        <div className="report-chart">
          <ConvergenceChart result={result} />
        </div>
      </section>

      <footer className="flex flex-col gap-1.5 border-t border-line-2 pt-4 text-[12px] text-ink-3">
        {provenanceLines(result).map((line) => (
          <span key={line}>{line}</span>
        ))}
        <span>
          Methods and definitions:{" "}
          <Link href="/methods" className="underline decoration-line-5 underline-offset-4">
            poros.sintim.studio/methods
          </Link>
        </span>
        <span className="break-all" data-report-link>
          Case link: {link}
        </span>
      </footer>
    </main>
  );
}

function enteredText(input: Input): string {
  return fieldsOf(input.dist)
    .map((field) => {
      const value = fieldValue(input.dist, field);
      return value === undefined ? "" : `${FIELD_LABELS[field]} ${quantityText(value, input.unit)}`;
    })
    .filter(Boolean)
    .join(", ");
}

function ReportTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-[12px] border border-line-2">
      <table className="data-table">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" style={{ textAlign: "left" }}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j === 0 ? "text text-ink-1" : "text"} style={{ textAlign: "left", whiteSpace: "normal" }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
