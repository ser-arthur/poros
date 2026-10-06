"use client";

import { useState } from "react";
import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { formatNumber, formatPercent, INPUT_NAMES, type CorrelatableKey, type RunResult } from "@poros/engine";
import { SHORT_NAMES, listOf, quantityText } from "@/lib/labels";
import { unitText } from "./distribution";
import { ChartFigure, Tooltip, localPoint, tick } from "./frame";

function inputUnit(result: RunResult, key: CorrelatableKey): string {
  return result.inputs[key]?.unit ?? "fraction";
}

function signedPercent(share: number): string {
  const text = formatPercent(Math.abs(share) / 100);
  return share < 0 ? `−${text}` : `+${text}`;
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} aria-hidden="true" />;
}

export function TornadoChart({ result }: { result: RunResult }) {
  const unit = unitText(result);
  const bars = result.sensitivity.tornado;
  const base = result.sensitivity.deterministic;
  return (
    <ChartFigure
      id="tornado"
      title="Swing tornado"
      term="tornado"
      height={bars.length * 40 + 40}
      controls={
        <div className="flex flex-wrap gap-3.5 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <Swatch color="var(--low)" />
            Input at its P90 (low)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch color="var(--high)" />
            Input at its P10 (high)
          </span>
        </div>
      }
      table={
        <table className="data-table">
          <caption>
            STOIIP in {unit} with one input moved to its own P90 and P10 and every other input at its P50 ({formatNumber(base)} {unit})
          </caption>
          <thead>
            <tr>
              <th scope="col">Input</th>
              <th scope="col">Input P90</th>
              <th scope="col">STOIIP at P90</th>
              <th scope="col">Input P10</th>
              <th scope="col">STOIIP at P10</th>
              <th scope="col">Swing</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.key}>
                <td className="text">{INPUT_NAMES[bar.key]}</td>
                <td>{quantityText(bar.inputLow, inputUnit(result, bar.key))}</td>
                <td>{formatNumber(bar.outputAtLow)}</td>
                <td>{quantityText(bar.inputHigh, inputUnit(result, bar.key))}</td>
                <td>{formatNumber(bar.outputAtHigh)}</td>
                <td>{formatNumber(bar.width)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <TornadoPlot result={result} width={width - 24} />}
    </ChartFigure>
  );
}

function TornadoPlot({ result, width }: { result: RunResult; width: number }) {
  const [hover, setHover] = useState<{ key: CorrelatableKey; side: "low" | "high" } | null>(null);
  const unit = unitText(result);
  const bars = result.sensitivity.tornado;
  const base = result.sensitivity.deterministic;
  const narrow = width < 520;
  const row = 40;
  const nameWidth = narrow ? 70 : 132;
  const endLabel = (value: number, key: CorrelatableKey) => (narrow ? formatNumber(value) : quantityText(value, inputUnit(result, key)));
  const m = { left: nameWidth + 10, right: 10, top: 8, bottom: 30 };
  const height = m.top + bars.length * row + m.bottom;
  const labelWidth = (value: number, key: CorrelatableKey) => endLabel(value, key).length * 6.7 + 8;
  let leftRoom = 0;
  let rightRoom = 0;
  for (const bar of bars) {
    for (const [end, value] of [
      [bar.outputAtLow, bar.inputLow],
      [bar.outputAtHigh, bar.inputHigh],
    ] as const) {
      if (end < base) leftRoom = Math.max(leftRoom, labelWidth(value, bar.key));
      else rightRoom = Math.max(rightRoom, labelWidth(value, bar.key));
    }
  }
  const extent = bars.flatMap((bar) => [bar.outputAtLow, bar.outputAtHigh]).concat(base);
  const lo = Math.min(...extent);
  const hi = Math.max(...extent);
  const x = scaleLinear()
    .domain([lo, hi === lo ? lo + 1 : hi])
    .range([m.left + leftRoom, width - m.right - rightRoom]);
  const ticks = x.ticks(narrow ? 4 : 6);
  const barFor = (bar: (typeof bars)[number], side: "low" | "high") => {
    const end = side === "low" ? bar.outputAtLow : bar.outputAtHigh;
    const x0 = Math.min(x(base), x(end));
    const x1 = Math.max(x(base), x(end));
    return { x0, x1, end };
  };
  const active = hover ? bars.find((bar) => bar.key === hover.key) : null;
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block"
        role="img"
        aria-label={`Swing tornado: ${bars.map((bar) => INPUT_NAMES[bar.key]).join(", ")}, widest first`}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {ticks.map((t) => (
            <path key={t} d={`M${x(t)} ${m.top}V${height - m.bottom + 4}`} />
          ))}
        </g>
        {bars.map((bar, i) => {
          const top = m.top + i * row + 12;
          return (
            <g key={bar.key}>
              <text x={m.left - 10} y={top + 12} textAnchor="end" style={{ fontSize: narrow ? 12 : 12.5, fill: "var(--ink-1)" }}>
                {narrow ? SHORT_NAMES[bar.key] : INPUT_NAMES[bar.key]}
              </text>
              {(["low", "high"] as const).map((side) => {
                const { x0, x1, end } = barFor(bar, side);
                const value = side === "low" ? bar.inputLow : bar.inputHigh;
                const right = end >= base;
                const label = endLabel(value, bar.key);
                return (
                  <g key={side} onPointerEnter={() => setHover({ key: bar.key, side })}>
                    <rect
                      x={x0}
                      y={top}
                      width={Math.max(x1 - x0, 1)}
                      height={16}
                      rx={2}
                      fill={side === "low" ? "var(--low)" : "var(--high)"}
                      opacity={hover && (hover.key !== bar.key || hover.side !== side) ? 0.6 : 1}
                    />
                    <rect x={x0} y={top - 6} width={Math.max(x1 - x0, 1)} height={28} fill="transparent" />
                    <text
                      className="axis-text"
                      x={right ? x1 + 6 : x0 - 6}
                      y={top + 12}
                      textAnchor={right ? "start" : "end"}
                      style={{ fontSize: 11, fill: "var(--ink-2)" }}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
        <path d={`M${x(base)} ${m.top}V${height - m.bottom + 4}`} stroke="var(--ink-1)" strokeWidth={1.5} />
        <g className="axis-text" textAnchor="middle">
          {ticks
            .filter((t) => Math.abs(x(t) - x(base)) > 22)
            .map((t) => (
              <text key={t} x={x(t)} y={height - 8}>
                {tick(t)}
              </text>
            ))}
        </g>
        <text className="mark-label" x={x(base)} y={height - 8} textAnchor="middle" style={{ fontSize: 11 }}>
          {formatNumber(base)}
        </text>
      </svg>
      {hover && active && (
        <Tooltip x={barFor(active, hover.side).x1} y={m.top + bars.indexOf(active) * row + 12} width={width}>
          <div className="text-ink-3">
            {INPUT_NAMES[active.key]} at its {hover.side === "low" ? "P90" : "P10"} (
            {quantityText(hover.side === "low" ? active.inputLow : active.inputHigh, inputUnit(result, active.key))})
          </div>
          <div className="num">
            {formatNumber(hover.side === "low" ? active.outputAtLow : active.outputAtHigh)} {unit}
          </div>
        </Tooltip>
      )}
      <p className="m-0 mt-1 text-[12px] text-ink-3">
        Bars start from{" "}
        <span className="num text-ink-2">
          {formatNumber(base)} {unit}
        </span>
        , the result with every input at its P50.
      </p>
    </div>
  );
}

export function correlatedNote(result: RunResult): string | null {
  if (!result.sensitivity.overlapping || result.correlations.length === 0) return null;
  const keys: CorrelatableKey[] = [];
  for (const pair of result.correlations) for (const key of [pair.a, pair.b]) if (!keys.includes(key)) keys.push(key);
  return `${listOf(keys)} are correlated here, so their shares overlap.`;
}

export function ContributionChart({ result }: { result: RunResult }) {
  const entries = result.sensitivity.contributions;
  const note = correlatedNote(result);
  return (
    <ChartFigure
      id="contribution"
      title="Contribution to variance"
      term="contribution"
      subtitle={note ?? undefined}
      height={entries.length * 34 + 16}
      table={
        <table className="data-table">
          <caption>Signed share of variance from squared rank correlations with STOIIP</caption>
          <thead>
            <tr>
              <th scope="col">Input</th>
              <th scope="col">Rank correlation</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.key}>
                <td className="text">{INPUT_NAMES[entry.key]}</td>
                <td>{formatNumber(entry.rank)}</td>
                <td>{signedPercent(entry.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <ContributionPlot result={result} width={width - 24} />}
    </ChartFigure>
  );
}

function ContributionPlot({ result, width }: { result: RunResult; width: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const entries = result.sensitivity.contributions;
  const row = 34;
  const labelWidth = width < 380 ? 92 : 130;
  const height = entries.length * row + 8;
  const maxShare = Math.max(1, ...entries.map((entry) => Math.abs(entry.share)));
  const anyNegative = entries.some((entry) => entry.share < 0);
  const x = scaleLinear()
    .domain([anyNegative ? -maxShare : 0, maxShare])
    .range([labelWidth + 56, width - 56]);
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block"
        role="img"
        aria-label={`Contribution to variance: ${entries.map((entry) => `${INPUT_NAMES[entry.key]} ${signedPercent(entry.share)}`).join(", ")}`}
        onPointerLeave={() => setHover(null)}
      >
        <path d={`M${x(0)} 2V${height - 2}`} stroke="var(--axis)" />
        {entries.map((entry, i) => {
          const top = i * row + 10;
          const x0 = Math.min(x(0), x(entry.share));
          const x1 = Math.max(x(0), x(entry.share));
          const right = entry.share >= 0;
          return (
            <g key={entry.key} onPointerEnter={() => setHover(i)}>
              <rect x={0} y={top - 8} width={width} height={row} fill="transparent" />
              <text x={0} y={top + 11} style={{ fontSize: 12, fill: "var(--ink-1)" }}>
                {width < 380 ? SHORT_NAMES[entry.key] : INPUT_NAMES[entry.key]}
              </text>
              <rect x={x0} y={top} width={Math.max(x1 - x0, 1.5)} height={14} rx={2} fill="var(--ink-3)" opacity={hover === null || hover === i ? 1 : 0.6} />
              <text
                className="axis-text"
                x={right ? x1 + 6 : x0 - 6}
                y={top + 11}
                textAnchor={right ? "start" : "end"}
                style={{ fontSize: 11, fill: "var(--ink-2)" }}
              >
                {signedPercent(entry.share)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && entries[hover] && (
        <Tooltip x={x(entries[hover].share)} y={hover * row + 4} width={width}>
          <div className="text-ink-3">{INPUT_NAMES[entries[hover].key]}</div>
          <div className="num">
            {signedPercent(entries[hover].share)} of variance, rank correlation {formatNumber(entries[hover].rank)}
          </div>
        </Tooltip>
      )}
    </div>
  );
}

export function SpiderChart({ result }: { result: RunResult }) {
  const unit = unitText(result);
  const lines = result.sensitivity.spider;
  return (
    <ChartFigure
      id="spider"
      title="Spider plot"
      subtitle="STOIIP as one input steps through its percentiles, the others held at P50. Hover isolates a line."
      height={240}
      table={
        <table className="data-table">
          <caption>STOIIP in {unit} as each input steps from its 10th to its 90th percentile</caption>
          <thead>
            <tr>
              <th scope="col">Input percentile</th>
              {lines.map((l) => (
                <th key={l.key} scope="col">
                  {SHORT_NAMES[l.key]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines[0]?.percentiles.map((p, i) => (
              <tr key={p}>
                <td>{p}th</td>
                {lines.map((l) => (
                  <td key={l.key}>{formatNumber(l.values[i])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <SpiderPlot result={result} width={width - 24} height={230} />}
    </ChartFigure>
  );
}

function SpiderPlot({ result, width, height }: { result: RunResult; width: number; height: number }) {
  const lines = result.sensitivity.spider;
  const widest = result.sensitivity.tornado[0]?.key ?? lines[0]?.key;
  const [hover, setHover] = useState<{ key: CorrelatableKey; index: number } | null>(null);
  const unit = unitText(result);
  const m = { left: 44, right: 78, top: 12, bottom: 30 };
  const x = scaleLinear()
    .domain([10, 90])
    .range([m.left, width - m.right]);
  const all = lines.flatMap((l) => l.values);
  const y = scaleLinear()
    .domain([Math.min(...all), Math.max(...all)])
    .nice(4)
    .range([height - m.bottom, m.top]);
  const path = line<number>()
    .x((_, i) => x(lines[0].percentiles[i]))
    .y((v) => y(v));
  const focus = hover?.key ?? widest;
  const ends = lines.map((l) => ({ key: l.key, y: y(l.values[l.values.length - 1]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label={`Spider plot of STOIIP against input percentile for ${lines.length} inputs`}
        onPointerMove={(event) => {
          const point = localPoint(event);
          const index = Math.max(0, Math.min(8, Math.round((x.invert(point.x) - 10) / 10)));
          let best = lines[0];
          for (const l of lines) if (Math.abs(y(l.values[index]) - point.y) < Math.abs(y(best.values[index]) - point.y)) best = l;
          setHover({ key: best.key, index });
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {y.ticks(4).map((t) => (
            <path key={t} d={`M${m.left} ${y(t)}H${width - m.right}`} />
          ))}
        </g>
        <path d={`M${m.left} ${height - m.bottom}H${width - m.right}`} stroke="var(--axis)" />
        <g fill="none" strokeWidth={1.5} strokeLinejoin="round">
          {lines
            .filter((l) => l.key !== focus)
            .map((l) => (
              <path key={l.key} d={path(l.values) ?? ""} stroke="var(--muted-line)" />
            ))}
          {lines
            .filter((l) => l.key === focus)
            .map((l) => (
              <path key={l.key} d={path(l.values) ?? ""} stroke="var(--data)" strokeWidth={2.2} />
            ))}
        </g>
        <g style={{ fontSize: 11 }}>
          {ends.map((end) => (
            <text
              key={end.key}
              x={width - m.right + 6}
              y={end.y + 4}
              style={{ fill: end.key === focus ? "var(--ink-1)" : "var(--ink-3)", fontWeight: end.key === focus ? 500 : 400 }}
            >
              {SHORT_NAMES[end.key]}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="end">
          {y.ticks(4).map((t) => (
            <text key={t} x={m.left - 6} y={y(t) + 4}>
              {tick(t)}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="middle">
          {[10, 50, 90].map((p) => (
            <text key={p} x={x(p)} y={height - 10}>
              {p}th
            </text>
          ))}
        </g>
        {hover && (
          <circle
            cx={x(lines[0].percentiles[hover.index])}
            cy={y(lines.find((l) => l.key === hover.key)!.values[hover.index])}
            r={4}
            fill="var(--ground)"
            stroke="var(--ink-1)"
            strokeWidth={1.5}
          />
        )}
      </svg>
      {hover &&
        (() => {
          const l = lines.find((entry) => entry.key === hover.key)!;
          return (
            <Tooltip x={x(l.percentiles[hover.index])} y={y(l.values[hover.index])} width={width}>
              <div className="text-ink-3">
                {INPUT_NAMES[l.key]} at its {l.percentiles[hover.index]}th percentile ({quantityText(l.inputs[hover.index], inputUnit(result, l.key))})
              </div>
              <div className="num">
                {formatNumber(l.values[hover.index])} {unit}
              </div>
            </Tooltip>
          );
        })()}
    </div>
  );
}
