"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { scaleLinear } from "d3-scale";
import { UNITS, formatCount, formatNumber, formatPercent, type Prepared, type RunResult } from "@poros/engine";
import { Explainer } from "./explainer";
import { Alert, Check, ErrorMark, Play, Refresh } from "./icons";
import { ExceedanceChart, HistogramChart, LogProbabilityChart } from "./charts/distribution";
import { ContributionChart, SpiderChart, TornadoChart } from "./charts/sensitivity";
import { InputDistributions, ScatterChart } from "./charts/inputs";
import { ConvergenceChart } from "./charts/convergence";
import { ExportContext, tick, useWidth } from "./charts/frame";
import { TAB_MARKS } from "./marks";
import type { ExportMeta } from "@/lib/chart-export";

export type ResultsNotice = { tone: "stale" | "invalid" | "running"; text: string } | null;

const TABS = [
  { id: "distribution", label: "Distribution" },
  { id: "sensitivity", label: "Sensitivity" },
  { id: "inputs", label: "Inputs" },
  { id: "convergence", label: "Convergence" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const SAMPLING_NAMES = { lhs: "Latin Hypercube", mc: "Monte Carlo" } as const;

export function Results({
  result,
  prepared,
  notice,
  theme,
  exportMeta = null,
  onRun,
  onShowErrors,
}: {
  result: RunResult;
  prepared: Prepared | null;
  notice: ResultsNotice;
  theme: string;
  exportMeta?: ExportMeta | null;
  onRun?: () => void;
  onShowErrors?: () => void;
}) {
  const [tab, setTab] = useState<TabId>("distribution");
  const id = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((entry) => entry.id === tab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Home" || event.key === "End" || step !== 0) {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : (index + step + TABS.length) % TABS.length;
      setTab(TABS[next].id);
      tabs.current[next]?.focus();
    }
  };
  const dim = notice !== null;
  return (
    <section aria-label="Results" className="flex min-w-0 flex-col gap-4" aria-busy={notice?.tone === "running"}>
      {notice && <Notice notice={notice} onRun={onRun} onShowErrors={onShowErrors} />}
      <div className={dim ? "stale" : "fresh"}>
        <Hero result={result} />
      </div>
      <div role="tablist" aria-label="Result views" className="seg -mx-1 max-w-full self-start overflow-x-auto" onKeyDown={onKey}>
        {TABS.map((entry, i) => (
          <button
            key={entry.id}
            ref={(element) => {
              tabs.current[i] = element;
            }}
            type="button"
            role="tab"
            id={`${id}-${entry.id}-tab`}
            aria-selected={tab === entry.id}
            aria-controls={`${id}-${entry.id}`}
            tabIndex={tab === entry.id ? 0 : -1}
            onClick={() => setTab(entry.id)}
            className="inline-flex items-center gap-2"
          >
            <TabMark id={entry.id} />
            {entry.label}
          </button>
        ))}
      </div>
      <ExportContext.Provider value={exportMeta}>
        <div className={dim ? "stale" : "fresh"}>
          <Panel id={`${id}-distribution`} labelledBy={`${id}-distribution-tab`} hidden={tab !== "distribution"}>
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-[2_1_520px]">
                <ExceedanceChart result={result} />
              </div>
              <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
                <HistogramChart result={result} />
                <LogProbabilityChart result={result} />
              </div>
            </div>
          </Panel>
          <Panel id={`${id}-sensitivity`} labelledBy={`${id}-sensitivity-tab`} hidden={tab !== "sensitivity"}>
            <div className="flex flex-col gap-4">
              <TornadoChart result={result} />
              <div className="flex flex-wrap gap-4">
                <div className="min-w-0 flex-[1_1_340px]">
                  <ContributionChart result={result} />
                </div>
                <div className="min-w-0 flex-[1_1_340px]">
                  <SpiderChart result={result} />
                </div>
              </div>
            </div>
          </Panel>
          <Panel id={`${id}-inputs`} labelledBy={`${id}-inputs-tab`} hidden={tab !== "inputs"}>
            <div className="flex flex-col gap-4">
              <InputDistributions result={result} prepared={prepared} theme={theme} />
              <div className="max-w-[760px]">
                <ScatterChart result={result} prepared={prepared} theme={theme} />
              </div>
            </div>
          </Panel>
          <Panel id={`${id}-convergence`} labelledBy={`${id}-convergence-tab`} hidden={tab !== "convergence"}>
            <ConvergenceChart result={result} />
          </Panel>
        </div>
      </ExportContext.Provider>
    </section>
  );
}

function TabMark({ id }: { id: TabId }) {
  const Mark = TAB_MARKS[id];
  return <Mark />;
}

export function Notice({ notice, onRun, onShowErrors }: { notice: NonNullable<ResultsNotice>; onRun?: () => void; onShowErrors?: () => void }) {
  if (notice.tone === "running") {
    return (
      <div className="banner updating no-print" role="status" data-notice="running">
        <span className="lead">{notice.text}</span>
        <span className="track" aria-hidden="true">
          <span />
        </span>
      </div>
    );
  }
  if (notice.tone === "invalid") {
    return (
      <div className="banner bad no-print" role="status" data-notice="invalid">
        <span className="lead">
          <ErrorMark style={{ color: "var(--bad)", flex: "none" }} />
          {notice.text}
        </span>
        {onShowErrors && (
          <button type="button" className="mini" onClick={onShowErrors}>
            Show entries
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="banner no-print" role="status" data-notice="stale">
      <span className="lead">
        <Refresh size={15} style={{ flex: "none" }} />
        {notice.text}
      </span>
      {onRun && (
        <button type="button" className="mini" onClick={onRun}>
          <Play size={10} />
          Run now
        </button>
      )}
    </div>
  );
}

function Panel({ id, labelledBy, hidden, children }: { id: string; labelledBy: string; hidden: boolean; children: ReactNode }) {
  return (
    <div id={id} role="tabpanel" aria-labelledby={labelledBy} hidden={hidden} data-panel={id}>
      {children}
    </div>
  );
}

function SettledStatus({ result }: { result: RunResult }) {
  const { settled } = result;
  if (settled.settled) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2" data-settled="true">
        <Check style={{ color: "var(--good)" }} />
        Settled: widest interval ±{formatPercent(settled.widest)} (99.9%)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2" data-settled="false">
      <Alert style={{ color: "var(--method)" }} />
      Not settled: widest interval ±{formatPercent(settled.widest)}.
      {settled.suggestedRuns !== null && ` About ${formatCount(settled.suggestedRuns)} runs would settle it.`}
    </span>
  );
}

type Label = { key: "p90" | "p50" | "p10"; text: string; value: number; size: number; center: number };

export function placeLabels(labels: Label[], width: number): number[] {
  const widths = labels.map((label) => label.text.length * label.size * 0.62 + 8);
  const centers = labels.map((label) => label.center);
  const p50 = 1;
  for (const i of [0, 2]) {
    const gap = 14;
    const minimum = (widths[p50] + widths[i]) / 2 + gap;
    const distance = centers[i] - centers[p50];
    if (Math.abs(distance) < minimum) centers[i] = centers[p50] + Math.sign(distance || (i === 0 ? -1 : 1)) * minimum;
  }
  return centers.map((center, i) => Math.min(Math.max(center, widths[i] / 2), width - widths[i] / 2));
}

function Hero({ result }: { result: RunResult }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { summary } = result;
  const unit = UNITS[result.unit];
  const scale = useMemo(() => {
    const narrow = summary.p90 > 0.5 * summary.p10;
    const span = summary.p10 - summary.p90;
    const domain: [number, number] = narrow ? [Math.max(0, summary.p90 - span), summary.p10 + span] : [0, summary.p10 * 1.45];
    return scaleLinear().domain(domain).nice(6).range([0, 100]);
  }, [summary.p90, summary.p10]);
  const ticks = scale.ticks(6);
  const pct = (value: number) => Math.min(100, Math.max(0, scale(value)));
  const labels: Label[] = [
    { key: "p90", text: formatNumber(summary.p90), value: summary.p90, size: 22, center: (pct(summary.p90) / 100) * width },
    { key: "p50", text: formatNumber(summary.p50), value: summary.p50, size: 48, center: (pct(summary.p50) / 100) * width },
    { key: "p10", text: formatNumber(summary.p10), value: summary.p10, size: 22, center: (pct(summary.p10) / 100) * width },
  ];
  const centers = width > 0 ? placeLabels(labels, width) : labels.map((label) => label.center);
  const rangeLabel = `Range from P90 ${formatNumber(summary.p90)} to P10 ${formatNumber(summary.p10)} ${unit.label} on a ${tick(scale.domain()[0])} to ${tick(scale.domain()[1])} scale, with P50 ${formatNumber(summary.p50)} marked`;
  const stats = [
    { label: "Mean", value: formatNumber(summary.mean), term: null },
    { label: "Swanson's mean", value: formatNumber(summary.swanson), term: "swanson" as const },
    { label: "P10/P90", value: formatNumber(summary.ratio), term: "ratio" as const },
    { label: "Inputs at P50", value: formatNumber(result.sensitivity.deterministic), term: null },
  ];
  return (
    <div
      className="card"
      data-results="hero"
      data-values={JSON.stringify({
        p90: summary.p90,
        p50: summary.p50,
        p10: summary.p10,
        mean: summary.mean,
        sd: summary.sd,
        deterministic: result.sensitivity.deterministic,
      })}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-1 px-[18px] py-3">
        <div className="flex items-center gap-2.5">
          <h2 className="m-0 text-[15px] font-medium">Results</h2>
          <span className="chip num h-6 px-2.5 text-[11px]" title={unit.name} data-unit={result.unit}>
            {unit.label}
          </span>
          <Explainer term="percentiles" />
        </div>
        <SettledStatus result={result} />
      </div>
      <div className="px-[18px] pb-3.5 pt-[18px]">
        <div ref={ref} className="relative hidden h-[88px] sm:block">
          {labels.map((label, i) => (
            <div key={label.key} className="absolute bottom-1.5 text-center" style={{ left: centers[i], transform: "translateX(-50%)" }} data-stat={label.key}>
              <div className="mb-1 text-[12px] text-ink-3">{label.key.toUpperCase()}</div>
              <div className="num leading-none" style={{ fontSize: label.size, color: label.key === "p50" ? "var(--ink-strong)" : "var(--ink-2)" }}>
                {label.text}
              </div>
            </div>
          ))}
        </div>
        <div className="sm:hidden" data-stat-phone="p50">
          <div className="text-[12px] text-ink-3">P50</div>
          <div className="num mt-0.5 text-[40px] leading-[1.1]" style={{ color: "var(--ink-strong)" }}>
            {formatNumber(summary.p50)}
          </div>
        </div>
        <div role="img" aria-label={rangeLabel} className="relative mt-[18px] h-3 rounded-full border border-line-3 sm:mt-0">
          {ticks.slice(1, -1).map((t) => (
            <span key={t} className="absolute bottom-0 top-0 w-px bg-line-2" style={{ left: `${pct(t)}%` }} />
          ))}
          <span
            className="absolute bottom-0.5 top-0.5 rounded-full"
            style={{ left: `${pct(summary.p90)}%`, width: `${Math.max(pct(summary.p10) - pct(summary.p90), 0.5)}%`, background: "var(--band)" }}
          />
          <span
            className="absolute -bottom-[7px] -top-[7px] -ml-[1.5px] w-[3px] rounded-[2px]"
            style={{ left: `${pct(summary.p50)}%`, background: "var(--data)" }}
          />
        </div>
        <div aria-hidden="true" className="num relative mt-[9px] h-3.5 text-[10.5px] text-ink-3">
          {ticks.map((t, i) => (
            <span
              key={t}
              className={`absolute top-0 ${i > 0 && i < ticks.length - 1 && i % 2 === 1 ? "hidden sm:inline" : ""}`}
              style={{ left: `${pct(t)}%`, transform: pct(t) <= 0 ? undefined : pct(t) >= 100 ? "translateX(-100%)" : "translateX(-50%)" }}
            >
              {tick(t)}
            </span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 border-t border-line-1 sm:hidden">
        {(["p90", "p10"] as const).map((key, i) => (
          <div key={key} className={`px-3.5 py-2.5 ${i === 0 ? "border-r border-line-1" : ""}`}>
            <div className="text-[12px] text-ink-3">{key.toUpperCase()}</div>
            <div className="num mt-[3px] text-[18px]">{formatNumber(summary[key])}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 border-t border-line-1 sm:grid-cols-4">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            className={`px-3.5 py-2.5 sm:px-[18px] sm:py-3 ${i % 2 === 0 ? "border-r border-line-1" : ""} ${i < 2 ? "border-b border-line-1 sm:border-b-0" : ""} ${i === 1 ? "sm:border-r" : ""}`}
            data-stat={stat.label}
          >
            <div className="flex items-center gap-0.5 text-[12px] text-ink-3">
              {stat.label}
              {stat.term && <Explainer term={stat.term} align={i >= 2 ? "right" : "left"} />}
            </div>
            <div className="num mt-[3px] text-[17px]">{stat.value}</div>
          </div>
        ))}
      </div>
      <p className="m-0 border-t border-line-1 px-[18px] py-2.5 text-[11.5px] text-ink-3" data-provenance>
        {unit.dimension === "mass" ? "Stock-tank oil mass, from volumes at" : "Stock-tank volumes at"} {result.standardConditions}. {formatCount(result.runs)}{" "}
        runs, seed {result.seed}, {SAMPLING_NAMES[result.sampling]}, engine {result.engineVersion}, {formatCount(Math.round(result.elapsedMs))} ms.
      </p>
    </div>
  );
}
