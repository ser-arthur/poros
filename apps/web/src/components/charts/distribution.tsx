"use client";

import { useId, useMemo, useState } from "react";
import { bisector } from "d3-array";
import { scaleLinear, scaleLog } from "d3-scale";
import { line } from "d3-shape";
import { formatNumber, formatPercent, lognormalQuantile, standardNormalQuantile, UNITS, type RunResult } from "@poros/engine";
import { ChartFigure, Tooltip, localPoint, percentTick, tick } from "./frame";

export function unitText(result: RunResult): string {
  return UNITS[result.unit].label;
}

export function percent(share: number): string {
  return formatPercent(share);
}

const CHANCES = [0.99, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05, 0.01];

export function exceedanceValue(result: RunResult, chance: number): number {
  const { value } = result.exceedance;
  return value[Math.round((1 - chance) * (value.length - 1))];
}

export function chanceAtLeast(result: RunResult, x: number): number {
  const { value, probability } = result.exceedance;
  const n = value.length;
  if (x <= value[0]) return 1;
  if (x >= value[n - 1]) return 0;
  const i = bisector((v: number) => v).left(value, x);
  const t = (x - value[i - 1]) / (value[i] - value[i - 1] || 1);
  return probability[i - 1] + t * (probability[i] - probability[i - 1]);
}

export function volumeDomain(result: RunResult, ticks: number): [number, number] {
  const upper = exceedanceValue(result, 0.005) * 1.04;
  const scale = scaleLinear().domain([0, upper]).nice(ticks);
  return scale.domain() as [number, number];
}

export function ExceedanceChart({ result, compact = false }: { result: RunResult; compact?: boolean }) {
  const [overlay, setOverlay] = useState(false);
  const unit = unitText(result);
  const { summary } = result;
  return (
    <ChartFigure
      id="exceedance"
      title="Exceedance curve"
      term="exceedance"
      height={compact ? 250 : 340}
      controls={
        <button type="button" role="switch" aria-checked={overlay} className="switch" onClick={() => setOverlay((on) => !on)}>
          <span className="track">
            <span className="knob" />
          </span>
          Lognormal overlay
        </button>
      }
      table={
        <table className="data-table">
          <caption>
            Chance of finding at least each volume, {result.runs.toLocaleString("en-GB")} runs, {unit}
          </caption>
          <thead>
            <tr>
              <th scope="col">Chance of at least</th>
              <th scope="col">STOIIP ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {CHANCES.map((chance) => (
              <tr key={chance}>
                <td>{percent(chance)}</td>
                <td>{formatNumber(exceedanceValue(result, chance))}</td>
              </tr>
            ))}
            <tr>
              <td className="text">Mean</td>
              <td>{formatNumber(summary.mean)}</td>
            </tr>
          </tbody>
        </table>
      }
    >
      {(width) => <ExceedancePlot result={result} width={width - 24} height={compact ? 250 : Math.max(260, Math.min(360, width * 0.48))} overlay={overlay} />}
    </ChartFigure>
  );
}

function ExceedancePlot({ result, width, height, overlay }: { result: RunResult; width: number; height: number; overlay: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const narrow = width < 480;
  const m = { left: narrow ? 44 : 56, right: 14, top: 14, bottom: 42 };
  const unit = unitText(result);
  const { summary, exceedance, lognormal } = result;
  const shape = useMemo(() => {
    const x = scaleLinear()
      .domain(volumeDomain(result, 6))
      .range([m.left, width - m.right]);
    const y = scaleLinear()
      .domain([0, 1])
      .range([height - m.bottom, m.top]);
    const curve = line<number>()
      .x((i) => x(exceedance.value[i]))
      .y((i) => y(exceedance.probability[i]))(Array.from(exceedance.value, (_, i) => i));
    const fitted =
      lognormal.excluded === 0 && Number.isFinite(lognormal.sigma)
        ? line<number>()
            .x((p) => x(lognormalQuantile(lognormal, 1 - p)))
            .y((p) => y(p))(Array.from({ length: 199 }, (_, i) => 0.995 - (i * 0.99) / 198))
        : null;
    return { x, y, curve, fitted };
  }, [result, width, height, narrow, m.left, m.right, m.top, m.bottom, exceedance, lognormal]);
  const { x, y, curve, fitted } = shape;
  const markers = [
    { label: "P90", value: summary.p90, chance: 0.9 },
    { label: "P50", value: summary.p50, chance: 0.5 },
    { label: "P10", value: summary.p10, chance: 0.1 },
  ];
  const hoverChance = hover === null ? null : chanceAtLeast(result, hover);
  const clip = `plot-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label={`Exceedance curve: P90 ${formatNumber(summary.p90)}, P50 ${formatNumber(summary.p50)} and P10 ${formatNumber(summary.p10)} ${unit}`}
        onPointerMove={(event) => {
          const { x: px } = localPoint(event);
          if (px < m.left || px > width - m.right) return setHover(null);
          setHover(x.invert(px));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {[0.25, 0.5, 0.75, 1].map((p) => (
            <path key={p} d={`M${m.left} ${y(p)}H${width - m.right}`} />
          ))}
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
          STOIIP, {unit}
        </text>
        {!narrow && (
          <text
            className="axis-title"
            x={14}
            y={(m.top + height - m.bottom) / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${(m.top + height - m.bottom) / 2})`}
          >
            Chance of at least
          </text>
        )}
        <clipPath id={clip}>
          <rect x={m.left} y={0} width={width - m.left - m.right} height={height} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          {fitted && overlay && <path d={fitted} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" data-overlay="lognormal" />}
          <path d={curve ?? ""} fill="none" stroke="var(--data)" strokeWidth={2} strokeLinejoin="round" />
        </g>
        <path d={`M${x(summary.mean)} ${y(0) - 7}V${y(0)}`} stroke="var(--ink-2)" strokeWidth={1.5} />
        <text x={x(summary.mean) + 5} y={y(0) - 10} style={{ fontSize: 11, fill: "var(--ink-3)" }}>
          Mean {formatNumber(summary.mean)}
        </text>
        <g stroke="var(--ground)" strokeWidth={2} fill="var(--data)">
          {markers.map((marker) => (
            <circle key={marker.label} cx={x(marker.value)} cy={y(marker.chance)} r={5} />
          ))}
        </g>
        <g className="mark-label">
          {markers.map((marker) => (
            <text key={marker.label} x={x(marker.value) + 10} y={y(marker.chance) - 6}>
              {marker.label} {formatNumber(marker.value)}
            </text>
          ))}
        </g>
        {hover !== null && hoverChance !== null && (
          <g pointerEvents="none">
            <path d={`M${x(hover)} ${m.top}V${y(0)}`} stroke="var(--ink-3)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(hoverChance)} r={4} fill="var(--ground)" stroke="var(--ink-1)" strokeWidth={1.5} />
          </g>
        )}
      </svg>
      {hover !== null && hoverChance !== null && (
        <Tooltip x={x(hover)} y={y(hoverChance)} width={width}>
          <div className="text-ink-3">At least</div>
          <div className="num">
            {formatNumber(hover)} {unit}: {percent(hoverChance)} chance
          </div>
        </Tooltip>
      )}
    </div>
  );
}

function histogramNote(result: RunResult, tallest: number): string {
  const unit = unitText(result);
  const [, end] = volumeDomain(result, 6);
  const beyond = chanceAtLeast(result, end);
  const tail = beyond > 0 ? ` ${percent(beyond)} of runs lie above ${tick(end)}, beyond the axis.` : "";
  return `${formatNumber(result.histogram.width)} ${unit} bins; the tallest holds ${formatPercent(tallest / 100)} of runs.${tail}`;
}

export function HistogramChart({ result }: { result: RunResult }) {
  const unit = unitText(result);
  const { histogram } = result;
  let tallest = 0;
  for (const share of histogram.share) tallest = Math.max(tallest, share);
  return (
    <ChartFigure
      id="histogram"
      title="Histogram"
      subtitle={histogramNote(result, tallest)}
      height={220}
      table={
        <table className="data-table">
          <caption>Share of runs in each bin, {unit}</caption>
          <thead>
            <tr>
              <th scope="col">From</th>
              <th scope="col">To</th>
              <th scope="col">Share of runs</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(histogram.share, (share, i) => (
              <tr key={i}>
                <td>{formatNumber(histogram.edges[i])}</td>
                <td>{formatNumber(histogram.edges[i + 1])}</td>
                <td>{formatPercent(share / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <HistogramPlot result={result} width={width - 24} height={210} />}
    </ChartFigure>
  );
}

function HistogramPlot({ result, width, height }: { result: RunResult; width: number; height: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const { histogram, summary } = result;
  const unit = unitText(result);
  const m = { left: 8, right: 8, top: 18, bottom: 26 };
  const n = histogram.share.length;
  const [d0, d1] = volumeDomain(result, 6);
  const x = scaleLinear()
    .domain([Math.min(d0, histogram.edges[0]), Math.max(d1, Math.min(histogram.edges[n], d1))])
    .range([m.left, width - m.right]);
  const visible = (i: number) => histogram.edges[i] < x.domain()[1];
  let peak = 0;
  for (const share of histogram.share) peak = Math.max(peak, share);
  const y = scaleLinear()
    .domain([0, peak || 1])
    .range([height - m.bottom, m.top]);
  const gap = x(histogram.edges[0] + histogram.width) - x(histogram.edges[0]) > 6 ? 1 : 0;
  const lines = [
    { label: "P90", value: summary.p90 },
    { label: "P50", value: summary.p50 },
    { label: "P10", value: summary.p10 },
  ];
  const ticks = x.ticks(width < 360 ? 3 : 5);
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label={`Histogram of ${result.runs.toLocaleString("en-GB")} results in ${unit}`}
        onPointerLeave={() => setHover(null)}
      >
        {Array.from(histogram.share, (share, i) => {
          if (!visible(i)) return null;
          const x0 = x(histogram.edges[i]) + gap;
          const x1 = Math.min(x(histogram.edges[i + 1]), width - m.right) - gap;
          if (x1 <= x0) return null;
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={x0} y={m.top} width={Math.max(x1 - x0, 0.5)} height={height - m.bottom - m.top} fill="transparent" />
              <rect
                x={x0}
                y={y(share)}
                width={Math.max(x1 - x0, 0.5)}
                height={y(0) - y(share)}
                fill="var(--data)"
                opacity={hover === null || hover === i ? 1 : 0.55}
                rx={Math.min(2, (x1 - x0) / 2)}
              />
            </g>
          );
        })}
        <path d={`M${m.left} ${y(0)}H${width - m.right}`} stroke="var(--axis)" />
        <g stroke="var(--ink-1)" strokeDasharray="3 3" opacity={0.7} pointerEvents="none">
          {lines.map((l) => (
            <path key={l.label} d={`M${x(l.value)} ${m.top}V${y(0)}`} />
          ))}
        </g>
        <g className="axis-text" textAnchor="middle" style={{ fill: "var(--ink-2)" }}>
          {lines.map((l, i) => {
            const shift = i === 1 && x(lines[1].value) - x(lines[0].value) < 30 ? 14 : 0;
            return (
              <text key={l.label} x={x(l.value) + shift} y={m.top - 6}>
                {l.label}
              </text>
            );
          })}
        </g>
        <g className="axis-text" textAnchor="middle">
          {ticks.map((t) => (
            <text key={t} x={x(t)} y={height - 8}>
              {tick(t)}
            </text>
          ))}
        </g>
      </svg>
      {hover !== null && (
        <Tooltip x={x((histogram.edges[hover] + histogram.edges[hover + 1]) / 2)} y={y(histogram.share[hover])} width={width}>
          <div className="num">
            {formatNumber(histogram.edges[hover])} to {formatNumber(histogram.edges[hover + 1])} {unit}
          </div>
          <div className="text-ink-3">
            <span className="num text-ink-1">{formatPercent(histogram.share[hover] / 100)}</span> of runs
          </div>
        </Tooltip>
      )}
    </div>
  );
}

export function LogProbabilityChart({ result }: { result: RunResult }) {
  const unit = unitText(result);
  return (
    <ChartFigure
      id="log-probability"
      title="Log-probability"
      subtitle="A straight run means lognormal"
      height={220}
      table={
        <table className="data-table">
          <caption>Simulated values against the fitted lognormal, {unit}</caption>
          <thead>
            <tr>
              <th scope="col">Chance of at least</th>
              <th scope="col">Simulated</th>
              <th scope="col">Lognormal fit</th>
            </tr>
          </thead>
          <tbody>
            {result.logProbability.map((point) => (
              <tr key={point.exceedance}>
                <td>{percent(point.exceedance)}</td>
                <td>{formatNumber(point.value)}</td>
                <td>{formatNumber(point.fitted)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <LogProbabilityPlot result={result} width={width - 24} height={210} />}
    </ChartFigure>
  );
}

function LogProbabilityPlot({ result, width, height }: { result: RunResult; width: number; height: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const unit = unitText(result);
  const points = result.logProbability.filter((point) => point.value > 0);
  const m = { left: 40, right: 10, top: 10, bottom: 28 };
  const z = (exceedance: number) => standardNormalQuantile(1 - exceedance);
  const x = scaleLinear()
    .domain([z(0.995), z(0.005)])
    .range([m.left, width - m.right]);
  const values = points.flatMap((point) => [point.value, point.fitted]).filter((v) => v > 0);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const y = scaleLog()
    .domain([low / 1.15, high * 1.15])
    .range([height - m.bottom, m.top]);
  const fitted = line<(typeof points)[number]>()
    .x((point) => x(z(point.exceedance)))
    .y((point) => y(point.fitted))(points);
  const yTicks = y.ticks(4).filter((t, i, all) => all.length <= 5 || i % Math.ceil(all.length / 5) === 0);
  if (points.length === 0) return <p className="message muted">No positive results to plot on a log scale.</p>;
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label="Log-probability plot of the results against a fitted lognormal line"
        onPointerMove={(event) => {
          const { x: px } = localPoint(event);
          let best = 0;
          points.forEach((point, i) => {
            if (Math.abs(x(z(point.exceedance)) - px) < Math.abs(x(z(points[best].exceedance)) - px)) best = i;
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {yTicks.map((t) => (
            <path key={t} d={`M${m.left} ${y(t)}H${width - m.right}`} />
          ))}
        </g>
        <path d={fitted ?? ""} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="5 4" fill="none" />
        <g fill="var(--data)" stroke="var(--ground)" strokeWidth={1.5}>
          {points.map((point, i) => (
            <circle key={point.exceedance} cx={x(z(point.exceedance))} cy={y(point.value)} r={hover === i ? 5.5 : 4} />
          ))}
        </g>
        <g className="axis-text" textAnchor="end">
          {yTicks.map((t) => (
            <text key={t} x={m.left - 6} y={y(t) + 4}>
              {tick(t)}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="middle">
          {[0.99, 0.9, 0.5, 0.1, 0.01].map((p) => (
            <text key={p} x={x(z(p))} y={height - 8}>
              {percentTick(p)}
            </text>
          ))}
        </g>
      </svg>
      {hover !== null && points[hover] && (
        <Tooltip x={x(z(points[hover].exceedance))} y={y(points[hover].value)} width={width}>
          <div className="text-ink-3">{percent(points[hover].exceedance)} chance of at least</div>
          <div className="num">
            {formatNumber(points[hover].value)} {unit}
          </div>
          <div className="num text-ink-3">fit {formatNumber(points[hover].fitted)}</div>
        </Tooltip>
      )}
    </div>
  );
}
