import { useId, type SVGProps } from "react";
import type { DistributionType } from "@poros/engine";

type MarkProps = SVGProps<SVGSVGElement> & { size?: number };

const SHAPES: Readonly<Record<DistributionType, string>> = {
  lognormal: "M1 11 C3 11 4 2 6.5 2 C10 2 12 10 19 11",
  normal: "M1 11 C6 11 7 2 10 2 C13 2 14 11 19 11",
  beta: "M1 11 C5 11 7 2.5 11 2.5 C14 2.5 15 11 19 11",
  triangular: "M1 11 L7 2 L19 11",
  pert: "M1 11 C4 11 5.5 3 8 3 C11.5 3 13.5 11 19 11",
  uniform: "M1 11 H3 V3 H17 V11 H19",
  fixed: "M1 11 H19 M10 11 V3",
};

export function DistributionMark({ type, ...rest }: { type: DistributionType } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="20"
      height="12"
      viewBox="0 0 20 12"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinejoin="round"
      aria-hidden="true"
      data-mark={type}
      {...rest}
    >
      <path d={SHAPES[type]} />
      {type === "fixed" && <circle cx="10" cy="2.4" r="1.4" fill="currentColor" stroke="none" />}
    </svg>
  );
}

const CLOUD_X = [4, 5.4, 6.8, 8.2, 9.6, 11, 12.2] as const;
const CLOUD_SPREAD = [0.9, -0.7, 0.4, -1, 0.8, -0.35, 0.6] as const;

export function cloudPoints(rho: number): { x: number; y: number }[] {
  const r = Number.isFinite(rho) ? Math.max(-1, Math.min(1, rho)) : 0;
  const spread = 2.6 * Math.sqrt(1 - r * r);
  return CLOUD_X.map((x, i) => ({ x, y: Math.max(3.2, Math.min(12.8, 8 - r * 1.15 * (x - 8) + CLOUD_SPREAD[i] * spread)) }));
}

export function trendLine(rho: number): string {
  const r = Number.isFinite(rho) ? Math.max(-1, Math.min(1, rho)) : 0;
  const y = (x: number) => (8 - r * 1.15 * (x - 8)).toFixed(2);
  return `M3.5 ${y(3.5)} L12.5 ${y(12.5)}`;
}

export function CorrelationMark({ rho, size = 18, ...rest }: MarkProps & { rho: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="correlation" {...rest}>
      <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <path d={trendLine(rho)} stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" opacity="0.45" data-trend />
      <g fill="currentColor">
        {cloudPoints(rho).map((point) => (
          <circle key={point.x} cx={point.x} cy={point.y.toFixed(2)} r="1.05" />
        ))}
      </g>
    </svg>
  );
}

export function netBands(ntg: number | undefined): boolean[] {
  const n = ntg === undefined || !Number.isFinite(ntg) ? 3 : Math.max(0, Math.min(5, Math.round(ntg * 5)));
  return [0, 1, 2, 3, 4].map((i) => Math.floor(((i + 1) * n) / 5) > Math.floor((i * n) / 5));
}

export function NetToGrossMark({ value, size = 18, ...rest }: MarkProps & { value: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="ntg" data-input-mark {...rest}>
      <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" stroke="var(--line-5)" strokeWidth="1" />
      {netBands(value).map((net, i) => (
        <rect key={i} x="3.5" y={3.5 + i * 2.1} width="9" height="1.4" rx="0.7" fill={net ? "var(--ink-1)" : "var(--line-4)"} data-net={net} />
      ))}
    </svg>
  );
}

export function GrossThicknessMark({ size = 18, ...rest }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="gross-thickness" data-input-mark {...rest}>
      <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" stroke="var(--line-5)" strokeWidth="1" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x="3.5" y={3.5 + i * 2.1} width="9" height="1.4" rx="0.7" fill="var(--ink-1)" data-net="true" />
      ))}
    </svg>
  );
}

const AREA_OUTLINE = [
  [1.6, 13.4],
  [4, 4.6],
  [10.6, 1.7],
  [14.5, 5.6],
  [11.8, 13],
] as const;
const AREA_CREST = [10.4, 5.6] as const;

export function areaTier(scale: number): string {
  const [cx, cy] = AREA_CREST;
  const round = (v: number) => Number(v.toFixed(2));
  return AREA_OUTLINE.map(([x, y]) => `${round(cx + (x - cx) * scale)},${round(cy + (y - cy) * scale)}`).join(" ");
}

const AREA_TIERS = [
  { points: areaTier(1), opacity: 0.14 },
  { points: areaTier(0.62), opacity: 0.32 },
  { points: areaTier(0.28), opacity: 0.75 },
] as const;

export function AreaMark({ size = 18, ...rest }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      strokeLinejoin="round"
      aria-hidden="true"
      data-mark="area"
      data-input-mark
      {...rest}
    >
      {AREA_TIERS.map((tier, i) => (
        <polygon
          key={tier.points}
          points={tier.points}
          fillOpacity={tier.opacity}
          stroke={i === 0 ? "currentColor" : "none"}
          strokeWidth={i === 0 ? 1.1 : undefined}
          data-tier={i}
        />
      ))}
    </svg>
  );
}

const DROP_PATH = "M8 1.4 L11.81 7.02 A4.6 4.6 0 1 1 4.19 7.02 Z";
const OIL_TOP = 7.94;
const GAS = [
  { x: 8.55, y: 6.79, r: 0.7 },
  { x: 7.4, y: 5.34, r: 0.55 },
] as const;

export function ShrinkageMark({ size = 18, ...rest }: MarkProps) {
  const clip = `drop-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="boi" data-input-mark {...rest}>
      <defs>
        <clipPath id={clip}>
          <path d={DROP_PATH} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect x="2" y={OIL_TOP} width="12" height="6.76" fill="var(--logo)" data-oil={OIL_TOP} />
        {GAS.map((b) => (
          <circle key={b.y} cx={b.x} cy={b.y} r={b.r} fill="var(--ink-3)" data-gas />
        ))}
      </g>
      <path d={DROP_PATH} stroke="var(--ink-3)" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

export function DensityMark({ size = 18, ...rest }: MarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="density" data-input-mark {...rest}>
      <circle cx="8" cy="3.6" r="1.9" stroke="var(--ink-3)" strokeWidth="1" />
      <path
        d="M4.9 6.2 H11.1 Q11.9 6.2 12.1 7 L13.6 13.3 Q13.8 14.3 12.8 14.3 H3.2 Q2.2 14.3 2.4 13.3 L3.9 7 Q4.1 6.2 4.9 6.2 Z"
        stroke="var(--ink-3)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M8 7.7 L9.55 9.98 A1.87 1.87 0 1 1 6.45 9.98 Z" fill="var(--logo)" />
    </svg>
  );
}

export function grainRadius(porosity: number | undefined): number {
  const phi = porosity === undefined || !Number.isFinite(porosity) ? 0.215 : porosity;
  return Math.max(12, Math.min(25, 44 * Math.sqrt(Math.max(0, 1 - phi) / Math.PI)));
}

export function PorosityMark({ value, size = 18, ...rest }: MarkProps & { value: number | undefined }) {
  const r = grainRadius(value);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" data-mark="porosity" data-input-mark {...rest}>
      <rect x="28" y="28" width="44" height="44" fill="var(--logo)" />
      <g fill="var(--grain)">
        <circle cx="28" cy="28" r={r.toFixed(2)} />
        <circle cx="72" cy="28" r={r.toFixed(2)} />
        <circle cx="28" cy="72" r={r.toFixed(2)} />
        <circle cx="72" cy="72" r={r.toFixed(2)} />
      </g>
    </svg>
  );
}

export function waterHeight(sw: number | undefined): number {
  const value = sw === undefined || !Number.isFinite(sw) ? 0.5 : Math.max(0, Math.min(1, sw));
  return 12 * value;
}

export function SaturationMark({ value, size = 18, ...rest }: MarkProps & { value: number | undefined }) {
  const clip = `pore-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const water = waterHeight(value);
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" data-mark="sw" data-input-mark {...rest}>
      <defs>
        <clipPath id={clip}>
          <circle cx="8" cy="8" r="6" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect x="2" y="2" width="12" height={(12 - water).toFixed(2)} fill="var(--logo)" />
        <rect x="2" y={(14 - water).toFixed(2)} width="12" height={water.toFixed(2)} fill="var(--water)" data-water={water.toFixed(2)} />
      </g>
      <circle cx="8" cy="8" r="6.5" stroke="var(--ink-3)" strokeWidth="1" />
    </svg>
  );
}

export const Droplet = ({ size = 14, ...rest }: MarkProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" {...rest}>
    <path d="M12 3 C12 3 5.5 10.5 5.5 14.5 a6.5 6.5 0 0 0 13 0 C18.5 10.5 12 3 12 3z" />
  </svg>
);

export const TAB_MARKS = {
  distribution: (props: MarkProps) => (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true" {...props}>
      <path d="M2 3 C6 3 7 4 8 8 C9 12 10 13 14 13" />
    </svg>
  ),
  sensitivity: (props: MarkProps) => (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="3" y="2.2" width="10" height="2.4" rx="1" />
      <rect x="4.5" y="6.8" width="7" height="2.4" rx="1" />
      <rect x="6" y="11.4" width="4" height="2.4" rx="1" />
    </svg>
  ),
  inputs: (props: MarkProps) => (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} aria-hidden="true" {...props}>
      <path d="M1 13 C4 13 5 4 7 4 C9 4 10 13 13 13" />
      <path d="M4 13 C7 13 8 7.5 10 7.5 C12 7.5 13 13 15 13" opacity="0.6" />
    </svg>
  ),
  convergence: (props: MarkProps) => (
    <svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true" {...props}>
      <path d="M2 3 C6 6 9 7.5 14 8" />
      <path d="M2 13 C6 10 9 8.5 14 8" />
    </svg>
  ),
} as const;
