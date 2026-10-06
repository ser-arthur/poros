"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { scaleLinear } from "d3-scale";
import {
  ALL_KEYS,
  INPUT_NAMES,
  densityCurve,
  formatNumber,
  limitsIn,
  type CorrelatableKey,
  type InputUnit,
  type Prepared,
  type RunResult,
} from "@poros/engine";
import { DIST_LABELS } from "@/lib/case-state";
import { SHORT_NAMES, quantityText, unitLabel } from "@/lib/labels";
import { percent, unitText } from "./distribution";
import { ChartFigure, Tooltip, localPoint, tick, useWidth } from "./frame";

type Props = { result: RunResult; prepared: Prepared | null; theme: string };

function keysOf(result: RunResult): CorrelatableKey[] {
  return ALL_KEYS.filter((key) => result.inputs[key] !== undefined);
}

export function InputDistributions({ result, prepared }: Props) {
  const keys = keysOf(result);
  return (
    <ChartFigure
      id="input-distributions"
      title="Input distributions"
      subtitle="Each input as sampled, in its entered unit. Shading marks values outside physical limits; dashed lines mark P90, P50 and P10."
      height={180}
      table={
        <table className="data-table">
          <caption>Effective percentiles of each input after physical limits</caption>
          <thead>
            <tr>
              <th scope="col">Input</th>
              <th scope="col">Distribution</th>
              <th scope="col">P90</th>
              <th scope="col">P50</th>
              <th scope="col">P10</th>
              <th scope="col">Outside limits</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => {
              const input = result.inputs[key]!;
              const type = prepared?.inputs[key]?.model.kind;
              return (
                <tr key={key}>
                  <td className="text">{INPUT_NAMES[key]}</td>
                  <td className="text">{type ? DIST_LABELS[type] : ""}</td>
                  <td>{quantityText(input.effective.p90, input.unit)}</td>
                  <td>{quantityText(input.effective.p50, input.unit)}</td>
                  <td>{quantityText(input.effective.p10, input.unit)}</td>
                  <td>{percent(input.excluded)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      }
    >
      {() => (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))" }}>
          {keys.map((key) => (
            <MiniDistribution key={key} k={key} result={result} prepared={prepared} />
          ))}
        </div>
      )}
    </ChartFigure>
  );
}

function MiniDistribution({ k, result, prepared }: { k: CorrelatableKey; result: RunResult; prepared: Prepared | null }) {
  const input = result.inputs[k]!;
  const model = prepared?.inputs[k];
  const [hover, setHover] = useState<number | null>(null);
  const shape = useMemo(() => {
    if (!model || model.fixed) return null;
    const curve = densityCurve(model.truncated, 121);
    const x0 = curve.x[0];
    const x1 = curve.x[curve.x.length - 1];
    const pad = (x1 - x0) * 0.06 || 1;
    const domain: [number, number] = [x0 - pad, x1 + pad];
    let peak = 0;
    for (const y of curve.y) if (Number.isFinite(y)) peak = Math.max(peak, y);
    const sx = (x: number) => (200 * (x - domain[0])) / (domain[1] - domain[0]);
    const sy = (y: number) => 66 - (58 * (Number.isFinite(y) ? y : 0)) / (peak || 1);
    let d = `M0 66L${sx(x0).toFixed(2)} 66`;
    for (let i = 0; i < curve.x.length; i++) d += `L${sx(curve.x[i]).toFixed(2)} ${sy(curve.y[i]).toFixed(2)}`;
    d += `L${sx(x1).toFixed(2)} 66L200 66`;
    return { d, domain, sx };
  }, [model]);
  const kind = model?.model.kind;
  const caption = (
    <figcaption className="text-[13px] font-medium" data-export-text>
      {INPUT_NAMES[k]}{" "}
      <span className="font-normal text-ink-3">
        {unitLabel(input.unit)}, {kind ? DIST_LABELS[kind].toLowerCase() : "fixed"}
      </span>
    </figcaption>
  );
  if (!shape || !model) {
    return (
      <figure className="m-0 rounded-[12px] border border-line-2 p-3.5" data-mini={k}>
        {caption}
        <p className="message mt-2 text-ink-2" data-export-text>
          Fixed at {quantityText(input.effective.p50, input.unit)}.
        </p>
      </figure>
    );
  }
  const limit = limitsIn(k, input.unit as InputUnit);
  const { domain, sx, d } = shape;
  const marks = [input.effective.p90, input.effective.p50, input.effective.p10];
  const low = limit.min > domain[0] ? sx(limit.min) : 0;
  const high = limit.max < domain[1] ? sx(limit.max) : 200;
  const hoverValue = hover === null ? null : domain[0] + (hover / 200) * (domain[1] - domain[0]);
  return (
    <figure className="m-0 rounded-[12px] border border-line-2 p-3.5" data-mini={k}>
      {caption}
      <svg
        viewBox="0 0 200 70"
        preserveAspectRatio="none"
        className="mt-2 block h-[70px] w-full touch-pan-y"
        role="img"
        aria-label={`${INPUT_NAMES[k]} distribution from about ${formatNumber(domain[0])} to ${formatNumber(domain[1])} ${unitLabel(input.unit)}`}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setHover(((event.clientX - rect.left) / rect.width) * 200);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {low > 0 && <rect x={0} y={4} width={low} height={62} fill="var(--shade)" />}
        {high < 200 && <rect x={high} y={4} width={200 - high} height={62} fill="var(--shade)" />}
        {low > 0 && <path d={`M${low} 4V66`} stroke="var(--ink-3)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />}
        {high < 200 && <path d={`M${high} 4V66`} stroke="var(--ink-3)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />}
        <g stroke="var(--band)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke">
          {marks.map((value, i) => (
            <path key={i} d={`M${sx(value)} 8V66`} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <path d={d} fill="none" stroke="var(--ink-2)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
        <path d="M0 66H200" stroke="var(--axis)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        {hover !== null && <path d={`M${hover} 4V66`} stroke="var(--ink-1)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="num mt-1.5 flex flex-wrap justify-between gap-x-1 text-[11px] text-ink-2">
        {hoverValue !== null ? (
          <span>
            {quantityText(hoverValue, input.unit)} · {percent(model.truncated.cdf(hoverValue))} below
          </span>
        ) : (
          <>
            <span data-export-text>P90 {formatNumber(input.effective.p90)}</span>
            <span data-export-text>P50 {formatNumber(input.effective.p50)}</span>
            <span data-export-text>P10 {formatNumber(input.effective.p10)}</span>
          </>
        )}
      </div>
    </figure>
  );
}

export function ScatterChart({ result, theme }: Props) {
  const keys = keysOf(result).filter((key) => !result.inputs[key]!.fixed);
  const ranked = result.sensitivity.contributions.map((entry) => entry.key).filter((key) => keys.includes(key));
  const [chosen, setChosen] = useState<CorrelatableKey | null>(null);
  const key = chosen && keys.includes(chosen) ? chosen : (ranked[0] ?? keys[0]);
  const rankOf = (k: CorrelatableKey) => result.sensitivity.contributions.find((entry) => entry.key === k)?.rank;
  if (!key) return null;
  const shown = result.display.length;
  return (
    <ChartFigure
      id="scatter"
      title={`${INPUT_NAMES[key]} against STOIIP`}
      subtitle={`${shown.toLocaleString("en-GB")} of ${result.runs.toLocaleString("en-GB")} runs shown`}
      height={260}
      controls={
        <label className="inline-flex items-center gap-2 text-[12px] text-ink-3">
          Input
          <select className="field w-auto py-1 text-[12px]" value={key} onChange={(event) => setChosen(event.target.value as CorrelatableKey)}>
            {keys.map((k) => (
              <option key={k} value={k}>
                {INPUT_NAMES[k]}
              </option>
            ))}
          </select>
        </label>
      }
      table={
        <table className="data-table">
          <caption>Rank correlation of each input with STOIIP over all {result.runs.toLocaleString("en-GB")} runs</caption>
          <thead>
            <tr>
              <th scope="col">Input</th>
              <th scope="col">Rank correlation</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td className="text">{INPUT_NAMES[k]}</td>
                <td>{rankOf(k) === undefined ? "" : formatNumber(rankOf(k)!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <ScatterPlot result={result} k={key} rank={rankOf(key)} width={width - 24} height={250} theme={theme} />}
    </ChartFigure>
  );
}

function ScatterPlot({
  result,
  k,
  rank,
  width,
  height,
  theme,
}: {
  result: RunResult;
  k: CorrelatableKey;
  rank: number | undefined;
  width: number;
  height: number;
  theme: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const input = result.inputs[k]!;
  const xs = input.display;
  const ys = result.display;
  const unit = unitText(result);
  const m = { left: 46, right: 12, top: 12, bottom: 34 };
  const scales = useMemo(() => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y1 = 0;
    for (let i = 0; i < xs.length; i++) {
      x0 = Math.min(x0, xs[i]);
      x1 = Math.max(x1, xs[i]);
      y1 = Math.max(y1, ys[i]);
    }
    const x = scaleLinear()
      .domain([x0, x1 === x0 ? x0 + 1 : x1])
      .nice(5)
      .range([m.left, width - m.right]);
    const y = scaleLinear()
      .domain([0, y1 || 1])
      .nice(4)
      .range([height - m.bottom, m.top]);
    return { x, y };
  }, [xs, ys, width, height, m.left, m.right, m.top, m.bottom]);
  const { x, y } = scales;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const context = element.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const color = getComputedStyle(element).getPropertyValue("--data").trim() || "#c98500";
    context.fillStyle = color;
    context.globalAlpha = 0.55;
    for (let i = 0; i < xs.length; i++) {
      context.beginPath();
      context.arc(x(xs[i]), y(ys[i]), 1.6, 0, Math.PI * 2);
      context.fill();
    }
  }, [xs, ys, x, y, width, height, theme]);

  return (
    <div className="relative" style={{ width, height }}>
      <canvas ref={canvas} style={{ width, height }} className="absolute inset-0" aria-hidden="true" />
      <svg
        width={width}
        height={height}
        className="absolute inset-0 touch-pan-y"
        role="img"
        aria-label={`Scatter of ${INPUT_NAMES[k].toLowerCase()} against STOIIP for ${xs.length.toLocaleString("en-GB")} runs${rank === undefined ? "" : `, rank correlation ${formatNumber(rank)}`}`}
        onPointerMove={(event) => {
          const point = localPoint(event);
          let best = -1;
          let distance = 18 * 18;
          for (let i = 0; i < xs.length; i++) {
            const dx = x(xs[i]) - point.x;
            const dy = y(ys[i]) - point.y;
            const d = dx * dx + dy * dy;
            if (d < distance) {
              distance = d;
              best = i;
            }
          }
          setHover(best >= 0 ? best : null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {y.ticks(4).map((t) => (
            <path key={t} d={`M${m.left} ${y(t)}H${width - m.right}`} />
          ))}
        </g>
        <path d={`M${m.left} ${height - m.bottom}H${width - m.right}`} stroke="var(--axis)" />
        <g className="axis-text" textAnchor="end">
          {y.ticks(4).map((t) => (
            <text key={t} x={m.left - 6} y={y(t) + 4}>
              {tick(t)}
            </text>
          ))}
        </g>
        <g className="axis-text" textAnchor="middle">
          {x.ticks(width < 400 ? 4 : 6).map((t) => (
            <text key={t} x={x(t)} y={height - m.bottom + 16}>
              {tick(t)}
            </text>
          ))}
        </g>
        <text className="axis-title" x={(m.left + width - m.right) / 2} y={height - 4} textAnchor="middle">
          {INPUT_NAMES[k]}
          {input.unit === "fraction" ? "" : `, ${unitLabel(input.unit)}`}
        </text>
        {rank !== undefined && (
          <text className="mark-label" x={width - m.right} y={m.top + 10} textAnchor="end" style={{ fontSize: 12, fill: "var(--ink-2)" }}>
            rank correlation {formatNumber(rank)}
          </text>
        )}
        {hover !== null && <circle cx={x(xs[hover])} cy={y(ys[hover])} r={4.5} fill="none" stroke="var(--ink-1)" strokeWidth={1.5} />}
      </svg>
      {hover !== null && (
        <Tooltip x={x(xs[hover])} y={y(ys[hover])} width={width}>
          <div className="text-ink-3">Run {(hover + 1).toLocaleString("en-GB")}</div>
          <div className="num">
            {SHORT_NAMES[k]} {quantityText(xs[hover], input.unit)}
          </div>
          <div className="num">
            STOIIP {formatNumber(ys[hover])} {unit}
          </div>
        </Tooltip>
      )}
    </div>
  );
}
