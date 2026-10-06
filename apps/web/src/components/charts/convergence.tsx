"use client";

import { useState } from "react";
import { scaleLinear, scaleLog } from "d3-scale";
import { area, line } from "d3-shape";
import { formatCount, formatNumber, formatPercent, SETTLED_TOLERANCE, type ConvergencePoint, type RunResult } from "@poros/engine";
import { unitText } from "./distribution";
import { ChartFigure, Tooltip, localPoint, tick } from "./frame";

type Series = "p90" | "p50" | "p10" | "mean";
const SERIES: readonly { key: Series; label: string }[] = [
  { key: "p10", label: "P10" },
  { key: "mean", label: "Mean" },
  { key: "p50", label: "P50" },
  { key: "p90", label: "P90" },
];

export function widestHalfWidth(point: ConvergencePoint): number {
  return Math.max(
    ...(["p90", "p50", "p10"] as const).map((key) => {
      const [low, high] = point.intervals[key];
      return Math.max(point[key] - low, high - point[key]) / Math.abs(point[key]);
    }),
  );
}

export function settledAt(points: readonly ConvergencePoint[]): number | null {
  for (let i = 0; i < points.length; i++) {
    if (points.slice(i).every((point) => widestHalfWidth(point) <= SETTLED_TOLERANCE)) return points[i].runs;
  }
  return null;
}

export function ConvergenceChart({ result }: { result: RunResult }) {
  const unit = unitText(result);
  const points = result.convergence;
  const settled = settledAt(points);
  const subtitle =
    settled === null
      ? `Shaded bands are 99.9% intervals. Not every interval is inside ±1% by ${formatCount(result.runs)} runs.`
      : `Shaded bands are 99.9% intervals. Every interval is inside ±1% from ${formatCount(settled)} runs.`;
  return (
    <ChartFigure
      id="convergence"
      title="Convergence"
      term="convergence"
      subtitle={subtitle}
      height={300}
      table={
        <table className="data-table">
          <caption>Percentiles and mean at each checkpoint, {unit}, with the widest 99.9% interval</caption>
          <thead>
            <tr>
              <th scope="col">Runs</th>
              <th scope="col">P90</th>
              <th scope="col">P50</th>
              <th scope="col">P10</th>
              <th scope="col">Mean</th>
              <th scope="col">Widest interval</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.runs}>
                <td>{formatCount(point.runs)}</td>
                <td>{formatNumber(point.p90)}</td>
                <td>{formatNumber(point.p50)}</td>
                <td>{formatNumber(point.p10)}</td>
                <td>{formatNumber(point.mean)}</td>
                <td>±{formatPercent(widestHalfWidth(point))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <ConvergencePlot result={result} width={width - 24} height={290} settled={settled} />}
    </ChartFigure>
  );
}

function ConvergencePlot({ result, width, height, settled }: { result: RunResult; width: number; height: number; settled: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const unit = unitText(result);
  const points = result.convergence;
  const narrow = width < 520;
  const m = { left: 48, right: narrow ? 72 : 96, top: 14, bottom: 32 };
  const single = points.length < 2;
  const x = single
    ? scaleLinear()
        .domain([points[0].runs * 0.9, points[0].runs * 1.1])
        .range([m.left, width - m.right])
    : scaleLog()
        .domain([points[0].runs, points[points.length - 1].runs])
        .range([m.left, width - m.right]);
  const values = points.flatMap((point) => [point.intervals.p90[0], point.intervals.p10[1], point.intervals.mean[1]]);
  const y = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .nice(4)
    .range([height - m.bottom, m.top]);
  const band = (key: Series) =>
    area<ConvergencePoint>()
      .x((point) => x(point.runs))
      .y0((point) => y(point.intervals[key][0]))
      .y1((point) => y(point.intervals[key][1]))(points) ?? "";
  const trace = (key: Series) =>
    line<ConvergencePoint>()
      .x((point) => x(point.runs))
      .y((point) => y(point[key]))(points) ?? "";
  const last = points[points.length - 1];
  const labels = SERIES.map((series) => ({ ...series, y: y(last[series.key]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
  const xTicks = single ? [points[0].runs] : [1_000, 10_000, 100_000, 1_000_000].filter((t) => t >= points[0].runs && t <= last.runs).concat(last.runs);
  const uniqueTicks = [...new Set(xTicks)].filter((t, i, all) => i === all.length - 1 || x(all[all.length - 1]) - x(t) > 48);
  const hovered = hover === null ? null : points[hover];
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block touch-pan-y"
        role="img"
        aria-label={`Convergence of P90, P50, P10 and the mean from ${formatCount(points[0].runs)} to ${formatCount(last.runs)} runs`}
        onPointerMove={(event) => {
          const { x: px } = localPoint(event);
          let best = 0;
          points.forEach((point, i) => {
            if (Math.abs(x(point.runs) - px) < Math.abs(x(points[best].runs) - px)) best = i;
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {y.ticks(4).map((t) => (
            <path key={t} d={`M${m.left} ${y(t)}H${width - m.right}`} />
          ))}
        </g>
        <path d={`M${m.left} ${height - m.bottom}H${width - m.right}`} stroke="var(--axis)" />
        {settled !== null && !single && (
          <g>
            <path d={`M${x(settled)} ${m.top - 4}V${height - m.bottom}`} stroke="var(--ink-2)" strokeDasharray="4 4" />
            <text x={x(settled) - 6} y={m.top + 8} textAnchor="end" style={{ fontSize: 11, fill: "var(--ink-2)" }}>
              Settled (±1%)
            </text>
          </g>
        )}
        <path d={band("p10")} fill="var(--band-soft)" />
        <path d={band("p90")} fill="var(--band-soft)" />
        <path d={band("p50")} fill="var(--data-soft)" />
        <g fill="none" strokeLinejoin="round">
          <path d={trace("p10")} stroke="var(--ink-2)" strokeWidth={1.5} />
          <path d={trace("p90")} stroke="var(--ink-2)" strokeWidth={1.5} />
          <path d={trace("mean")} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
          <path d={trace("p50")} stroke="var(--data)" strokeWidth={2} />
        </g>
        <g className="mark-label">
          {labels.map((label) => (
            <text key={label.key} x={width - m.right + 8} y={label.y + 4} style={{ fill: label.key === "mean" ? "var(--ink-2)" : "var(--ink-1)" }}>
              {label.label} {formatNumber(last[label.key])}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="end">
          {y.ticks(4).map((t) => (
            <text key={t} x={m.left - 8} y={y(t) + 4}>
              {tick(t)}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="middle">
          {uniqueTicks.map((t) => (
            <text key={t} x={x(t)} y={height - 10}>
              {formatCount(t)}
            </text>
          ))}
        </g>
        {hovered && <path d={`M${x(hovered.runs)} ${m.top}V${height - m.bottom}`} stroke="var(--ink-3)" strokeDasharray="3 3" />}
      </svg>
      {hovered && (
        <Tooltip x={x(hovered.runs)} y={y(hovered.p50)} width={width}>
          <div className="text-ink-3">{formatCount(hovered.runs)} runs</div>
          {SERIES.map((series) => (
            <div key={series.key} className="num">
              {series.label} {formatNumber(hovered[series.key])} {unit}
            </div>
          ))}
          <div className="num text-ink-3">widest ±{formatPercent(widestHalfWidth(hovered))}</div>
        </Tooltip>
      )}
    </div>
  );
}
