"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { bisector } from "d3-array";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import {
  DEMO_CASE,
  UNITS,
  formatCount,
  formatNumber,
  outputUnitFor,
  parseCase,
  type Case,
  type OutputUnit,
  type RunFailure,
  type RunResult,
} from "@poros/engine";
import { SERIES, caseDifferences, comparable, labelDuplicates, p50Shift, sentence, signedShare, summaryLine, type Comparable } from "@/lib/compare";
import { workerRunner } from "@/lib/runner";
import {
  SAVED_LIMIT,
  addScenario,
  caseKey,
  readCurrent,
  readScenarios,
  removeScenario,
  saveMessage,
  saveTone,
  writeScenarios,
  type Scenario,
} from "@/lib/scenarios";
import { hashFor } from "@/lib/share";
import { ChartFigure, ExportContext, Tooltip, localPoint, percentTick, tick } from "./charts/frame";
import { Close, External, Spinner, Upload } from "./icons";
import { Toast, type ToastMessage } from "./messages";

type Entry = { id: string; slot: number; name: string; case: Case; key: string; current: boolean; savedAt?: string };
type Outcome = RunResult | RunFailure | "running" | "waiting";

const CHANCES = [0.99, 0.9, 0.75, 0.5, 0.25, 0.1, 0.01];

export function Compare() {
  const [current, setCurrent] = useState<Case | null>(null);
  const [saved, setSaved] = useState<Scenario[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCurrent(readCurrent() ?? DEMO_CASE);
    setSaved(readScenarios());
  }, []);

  const entries = useMemo<Entry[]>(() => {
    if (!current) return [];
    const currentKey = caseKey(current);
    const list: Entry[] = [{ id: "current", slot: 0, name: current.meta.name, case: current, key: currentKey, current: true }];
    for (const scenario of [...saved].sort((a, b) => a.slot - b.slot)) {
      const key = caseKey(scenario.case);
      if (key === currentKey) continue;
      list.push({ id: scenario.id, slot: scenario.slot, name: scenario.case.meta.name, case: scenario.case, key, current: false, savedAt: scenario.savedAt });
    }
    return labelDuplicates(list);
  }, [current, saved]);

  const keys = entries.map((entry) => entry.key).join(" ");
  useEffect(() => {
    if (entries.length === 0) return;
    const pending = entries.filter((entry) => typeof outcomes[entry.key] !== "object");
    if (pending.length === 0) return;
    let cancelled = false;
    const runner = workerRunner();
    setOutcomes((all) => ({ ...all, ...Object.fromEntries(pending.map((entry) => [entry.key, "waiting" as const])) }));
    (async () => {
      for (const entry of pending) {
        if (cancelled) return;
        setOutcomes((all) => ({ ...all, [entry.key]: "running" }));
        try {
          const outcome = await runner.run(entry.case);
          if (!cancelled) setOutcomes((all) => ({ ...all, [entry.key]: outcome }));
        } catch (error) {
          if (!cancelled)
            setOutcomes((all) => ({
              ...all,
              [entry.key]: {
                ok: false,
                engineVersion: "",
                errors: [{ severity: "error", rule: "simulation", field: "", text: (error as Error).message }],
                warnings: [],
              },
            }));
        }
      }
    })().finally(() => runner.dispose());
    return () => {
      cancelled = true;
      runner.dispose();
    };
  }, [keys]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  const unit: OutputUnit | null = current ? outputUnitFor(current.units.preset, current.units.output) : null;
  const shown = entries.map((entry) => {
    const outcome = outcomes[entry.key];
    const values = outcome && typeof outcome === "object" && outcome.ok && unit ? comparable(outcome, unit) : null;
    return { entry, outcome, values };
  });
  const ready = shown.filter((item): item is typeof item & { values: Comparable } => item.values !== null);
  const done = shown.filter((item) => item.outcome && typeof item.outcome === "object").length;
  const running = done < shown.length;
  const firstRun = running && ready.length === 0;
  const summary = ready.length > 0 && ready[0].entry.current ? summaryLine(ready.map((item) => ({ name: item.entry.name, values: item.values }))) : null;

  const remove = (id: string) => {
    const next = removeScenario(saved, id);
    writeScenarios(next);
    setSaved(next);
  };

  const addFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    let parsed;
    try {
      parsed = parseCase(JSON.parse(await chosen.text()));
    } catch {
      setMessage({ text: `${chosen.name} is not a Poros case file.`, tone: "error" });
      return;
    }
    if (!parsed.ok) {
      setMessage({ text: `${chosen.name} could not be read: ${parsed.error.message}`, tone: "error" });
      return;
    }
    const outcome = addScenario(saved, parsed.case);
    if (outcome.kind === "saved") {
      writeScenarios(outcome.list);
      setSaved(outcome.list);
    }
    setMessage({ text: saveMessage(outcome), tone: saveTone(outcome) });
  };

  const savedCount = entries.filter((entry) => !entry.current).length;
  const unitLabel = unit ? UNITS[unit].label : "";

  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-[1240px] flex-col gap-6 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-[26px] font-medium">Compare scenarios</h1>
          <p className="m-0 mt-1.5 max-w-[680px] text-ink-2" style={{ textWrap: "pretty" }} data-summary>
            {summary ??
              (entries.length < 2
                ? "Save cases from the workspace, or add case files, to compare up to four side by side: the current case and three saved ones."
                : "Running each scenario in your browser.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={addFile}
            aria-label="Case file to add"
            tabIndex={-1}
          />
          <button type="button" className="ghost" onClick={() => file.current?.click()} disabled={savedCount >= SAVED_LIMIT}>
            <Upload />
            Add case file
          </button>
        </div>
      </div>

      <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Scenarios">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="inline-flex min-h-8 max-w-full items-center gap-2.5 rounded-full border border-line-4 py-1 pl-3.5 pr-1.5"
            data-scenario={entry.current ? "current" : "saved"}
          >
            <Swatch slot={entry.slot} />
            <span className="truncate">{entry.name}</span>
            {entry.current && <span className="rounded-full border border-line-4 px-2 text-[11.5px] text-ink-3">current</span>}
            <Link href={`/workspace${hashFor(entry.case)}`} className="info" aria-label={`Open ${entry.name} in the workspace`}>
              <External size={13} />
            </Link>
            {!entry.current && (
              <button type="button" className="info" aria-label={`Remove ${entry.name}`} onClick={() => remove(entry.id)}>
                <Close size={13} />
              </button>
            )}
          </li>
        ))}
      </ul>

      {running && (
        <p className="m-0 inline-flex items-center gap-2 text-[12.5px] text-ink-3" role="status">
          <Spinner />
          Running {Math.min(done + 1, shown.length)} of {shown.length}
        </p>
      )}

      {unit && ready.length > 0 && (
        <ExportContext.Provider
          value={{
            caseName: "Compare scenarios",
            lines: ready.map((item) => `${item.entry.name}: ${formatCount(item.entry.case.simulation.runs)} runs, seed ${item.entry.case.simulation.seed}.`),
          }}
        >
          <ChartFigure
            id="compare-exceedance"
            title="Exceedance curves"
            subtitle={`Each scenario at its own run count, in ${unitLabel}. Dashed lines mark the P90 and P10 chances.`}
            height={360}
            table={<ChanceTable items={ready} unitLabel={unitLabel} />}
          >
            {(width) => <CompareChart items={ready} width={width - 24} unitLabel={unitLabel} />}
          </ChartFigure>
        </ExportContext.Provider>
      )}

      {unit && shown.length > 0 && !firstRun && (
        <div className="card overflow-x-auto">
          <table className="data-table min-w-[760px]" data-compare-table>
            <caption className="px-3.5 pt-3.5 text-[14px] font-medium text-ink-1">Results, {unitLabel}</caption>
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th scope="col">P90</th>
                <th scope="col">P50</th>
                <th scope="col">P10</th>
                <th scope="col">Mean</th>
                <th scope="col">P10/P90</th>
                <th scope="col">P50 against current</th>
                <th scope="col" style={{ textAlign: "left" }}>
                  Differs from current in
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ entry, outcome, values }) => {
                const base = ready.find((item) => item.entry.current)?.values;
                const differences = entry.current ? [] : caseDifferences(entries[0].case, entry.case);
                return (
                  <tr key={entry.id}>
                    <th scope="row" className="text-left text-[13.5px] font-normal text-ink-1">
                      <span className="inline-flex items-center gap-2">
                        <Swatch slot={entry.slot} />
                        {entry.name}
                      </span>
                    </th>
                    {values ? (
                      <>
                        <td>{formatNumber(values.p90)}</td>
                        <td>{formatNumber(values.p50)}</td>
                        <td>{formatNumber(values.p10)}</td>
                        <td>{formatNumber(values.mean)}</td>
                        <td>{formatNumber(values.ratio)}</td>
                        <td className={entry.current ? "text" : ""}>{entry.current ? "current" : base ? signedShare(p50Shift(values, base)) : ""}</td>
                      </>
                    ) : (
                      <td colSpan={6} className="text">
                        {outcomeText(outcome, entry, unit)}
                      </td>
                    )}
                    <td className="text" style={{ textAlign: "left", whiteSpace: "normal" }}>
                      {entry.current ? "" : differences.length === 0 ? "Nothing: the same case" : sentence(differences)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="m-0 px-3.5 pb-3.5 pt-2.5 text-[12px] text-ink-3">
            Saved cases live in this browser. Each scenario runs with its own seed and run count; open one in the workspace to change it.
          </p>
        </div>
      )}

      {message && <Toast message={message} />}
    </main>
  );
}

function outcomeText(outcome: Outcome | undefined, entry: Entry, unit: OutputUnit): string {
  if (outcome === undefined || outcome === "waiting") return "Waiting to run";
  if (outcome === "running") return "Running";
  if (!outcome.ok) return outcome.errors[0]?.text ?? "This case cannot run.";
  return `Results in ${UNITS[outcome.unit].label} cannot sit beside ${UNITS[unit].label}. Open it in the workspace to compare it in its own unit.`;
}

function Swatch({ slot }: { slot: number }) {
  const style = SERIES[slot];
  return (
    <svg width="18" height="6" aria-hidden="true" className="shrink-0">
      <path d="M1 3H17" stroke={style.color} strokeWidth={3} strokeDasharray={style.dash ? "4 2.5" : undefined} strokeLinecap="round" />
    </svg>
  );
}

type Ready = { entry: Entry; values: Comparable };

export function chanceAt(series: Comparable, x: number): number {
  const { values, probability } = series;
  const n = values.length;
  if (x <= values[0]) return 1;
  if (x >= values[n - 1]) return 0;
  const index = bisector((v: number) => v).left(values, x);
  const x0 = values[index - 1];
  const x1 = values[index];
  const t = (x - x0) / (x1 - x0 || 1);
  return probability[index - 1] + t * (probability[index] - probability[index - 1]);
}

export function valueAtChance(series: Comparable, chance: number): number {
  return series.values[Math.round((1 - chance) * (series.values.length - 1))];
}

function ChanceTable({ items, unitLabel }: { items: Ready[]; unitLabel: string }) {
  return (
    <table className="data-table">
      <caption>Volume reached at each chance, {unitLabel}</caption>
      <thead>
        <tr>
          <th scope="col">Chance of at least</th>
          {items.map((item) => (
            <th key={item.entry.id} scope="col">
              {item.entry.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {CHANCES.map((chance) => (
          <tr key={chance}>
            <td>{percentTick(chance)}</td>
            {items.map((item) => (
              <td key={item.entry.id}>{formatNumber(valueAtChance(item.values, chance))}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CompareChart({ items, width, unitLabel }: { items: Ready[]; width: number; unitLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const narrow = width < 520;
  const height = narrow ? 280 : 380;
  const m = { left: narrow ? 44 : 56, right: 16, top: 14, bottom: 42 };
  const upper = Math.max(...items.map((item) => valueAtChance(item.values, 0.005))) * 1.04;
  const x = scaleLinear()
    .domain([0, upper])
    .nice(6)
    .range([m.left, width - m.right]);
  const y = scaleLinear()
    .domain([0, 1])
    .range([height - m.bottom, m.top]);
  const curve = (series: Comparable) =>
    line<number>()
      .x((i) => x(series.values[i]))
      .y((i) => y(series.probability[i]))(Array.from(series.values, (_, i) => i)) ?? "";
  const order = [...items].sort((a, b) => b.entry.slot - a.entry.slot);
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label={`Exceedance curves for ${items.length} scenarios: ${items.map((item) => `${item.entry.name}, P50 ${formatNumber(item.values.p50)}`).join("; ")} ${unitLabel}`}
        onPointerMove={(event) => {
          const { x: px } = localPoint(event);
          setHover(px < m.left || px > width - m.right ? null : x.invert(px));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <path key={p} d={`M${m.left} ${y(p)}H${width - m.right}`} />
          ))}
        </g>
        <g stroke="var(--band)" strokeDasharray="3 4">
          <path d={`M${m.left} ${y(0.9)}H${width - m.right}`} />
          <path d={`M${m.left} ${y(0.1)}H${width - m.right}`} />
        </g>
        <g className="axis-text" textAnchor="end" style={{ fill: "var(--ink-2)" }}>
          <text x={width - m.right - 4} y={y(0.9) - 5}>
            P90 line
          </text>
          <text x={width - m.right - 4} y={y(0.1) - 5}>
            P10 line
          </text>
        </g>
        <path d={`M${m.left} ${y(0)}H${width - m.right}`} stroke="var(--axis)" />
        <g className="axis-text" textAnchor="end">
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <text key={p} x={m.left - 8} y={y(p) + 4}>
              {percentTick(p)}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="middle">
          {x.ticks(narrow ? 4 : 6).map((t) => (
            <text key={t} x={x(t)} y={height - m.bottom + 18}>
              {tick(t)}
            </text>
          ))}
        </g>
        <text className="axis-title" x={(m.left + width - m.right) / 2} y={height - 6} textAnchor="middle">
          STOIIP, {unitLabel}
        </text>
        <clipPath id="compare-plot">
          <rect x={m.left} y={0} width={width - m.left - m.right} height={height} />
        </clipPath>
        <g fill="none" strokeLinejoin="round" clipPath="url(#compare-plot)">
          {order.map((item) => {
            const style = SERIES[item.entry.slot];
            return (
              <path
                key={item.entry.id}
                d={curve(item.values)}
                stroke={style.color}
                strokeWidth={item.entry.current ? 2.4 : 2}
                strokeDasharray={style.dash}
                data-series={item.entry.slot}
              />
            );
          })}
        </g>
        <g stroke="var(--ground)" strokeWidth={2}>
          {order.flatMap((item) =>
            [0.9, 0.1].map((chance) => (
              <circle
                key={`${item.entry.id}-${chance}`}
                cx={x(chance === 0.9 ? item.values.p90 : item.values.p10)}
                cy={y(chance)}
                r={4.5}
                fill={SERIES[item.entry.slot].color}
              />
            )),
          )}
        </g>
        {hover !== null && <path d={`M${x(hover)} ${m.top}V${y(0)}`} stroke="var(--ink-3)" strokeDasharray="3 3" pointerEvents="none" />}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={m.top + 20} width={width}>
          <div className="text-ink-3">
            At least <span className="num text-ink-1">{formatNumber(hover)}</span> {unitLabel}
          </div>
          {items.map((item) => (
            <div key={item.entry.id} className="flex items-center gap-2">
              <Swatch slot={item.entry.slot} />
              <span className="max-w-[180px] truncate">{item.entry.name}</span>
              <span className="num ml-auto pl-3">{percentTick(Math.round(chanceAt(item.values, hover) * 1000) / 1000)}</span>
            </div>
          ))}
        </Tooltip>
      )}
      <p className="m-0 mt-1 text-[12px] text-ink-3">
        {items.map((item) => `${item.entry.name}: ${formatCount(item.entry.case.simulation.runs)} runs`).join(" · ")}
      </p>
    </div>
  );
}
