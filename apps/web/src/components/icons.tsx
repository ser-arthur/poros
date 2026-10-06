import { useId, type SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 14, ...rest }: IconProps) {
  return { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "aria-hidden": true, ...rest } as const;
}

export const ChevronDown = (props: IconProps) => (
  <svg {...base({ size: 12, ...props })} strokeWidth={2}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const ChevronRight = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export const Info = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.5" />
  </svg>
);

export const Check = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={2.2}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

export const Alert = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={2}>
    <path d="M12 3l9.5 17h-19z" />
    <path d="M12 10v4.5M12 17.5v.5" />
  </svg>
);

export const ErrorMark = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={2}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.5" />
  </svg>
);

export const Refresh = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
  </svg>
);

export const Edited = (props: IconProps) => (
  <svg {...base(props)} viewBox="0 0 14 14" stroke="none">
    <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
    <circle cx="7" cy="7" r="3" fill="currentColor" />
  </svg>
);

export const LatinHypercubeMark = (props: IconProps) => (
  <svg {...base({ size: 15, ...props })} viewBox="0 0 16 16" stroke="none">
    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M5.83 1.5V14.5M10.17 1.5V14.5M1.5 5.83H14.5M1.5 10.17H14.5" stroke="currentColor" strokeWidth="0.8" opacity="0.45" />
    <g fill="currentColor">
      <circle cx="3.67" cy="8" r="1.35" />
      <circle cx="8" cy="12.33" r="1.35" />
      <circle cx="12.33" cy="3.67" r="1.35" />
    </g>
  </svg>
);

export const MonteCarloMark = (props: IconProps) => (
  <svg {...base({ size: 15, ...props })} viewBox="0 0 16 16" stroke="none">
    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <g fill="currentColor">
      <circle cx="4.6" cy="5.2" r="1.35" />
      <circle cx="6.4" cy="6.9" r="1.35" />
      <circle cx="11.6" cy="10.4" r="1.35" />
      <circle cx="4.2" cy="11.8" r="1.35" />
    </g>
  </svg>
);

export const SAMPLING_MARKS = { lhs: LatinHypercubeMark, mc: MonteCarloMark } as const;

export const Dot = (props: IconProps) => (
  <svg {...base(props)} stroke="none" fill="currentColor">
    <circle cx="12" cy="12" r="4" />
  </svg>
);

export const Play = (props: IconProps) => (
  <svg {...base({ size: 12, ...props })} stroke="none" fill="currentColor">
    <path d="M7 4l13 8-13 8z" />
  </svg>
);

export const Share = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M10 14L21 3M21 3h-6M21 3v6M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
  </svg>
);

export const Download = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
  </svg>
);

export const Bookmark = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M6 3.5h12v17l-6-4.5-6 4.5z" />
  </svg>
);

export const Upload = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
  </svg>
);

export const External = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

export const Cross = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={2.2}>
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);

export const Plus = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const Close = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.8}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const Sun = (props: IconProps) => (
  <svg {...base({ size: 16, ...props })} strokeWidth={1.6}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const Moon = (props: IconProps) => (
  <svg {...base({ size: 16, ...props })} strokeWidth={1.6}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

export const Menu = (props: IconProps) => (
  <svg {...base({ size: 20, ...props })} strokeWidth={1.6}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const Table = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.6}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
  </svg>
);

export const Spinner = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={2} className="spin">
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
);

export function Wordmark({ height = 15, label = "Poros" }: { height?: number; label?: string }) {
  const clip = `oil-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="-2 -2 479 104" height={height} role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}>
          <rect x="95" y="37.6" width="90" height="56" />
        </clipPath>
      </defs>
      <circle cx="140" cy="50" r="40" fill="var(--logo)" clipPath={`url(#${clip})`} />
      <g fill="none" stroke="currentColor" strokeWidth="10">
        <path d="M5 100V5H40A25 25 0 0 1 40 55H5" />
        <circle cx="140" cy="50" r="45" />
        <path d="M215 100V5H250A25 25 0 0 1 250 55H215M243 55L275 100" />
        <circle cx="350" cy="50" r="45" />
        <path d="M468.6 19.8A22.5 22.5 0 1 0 447.5 50A22.5 22.5 0 1 1 426.4 80.2" />
      </g>
    </svg>
  );
}
