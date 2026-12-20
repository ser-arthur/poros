import Link from "next/link";
import { LINK_PREFIX } from "@poros/engine";
import { type LandingData } from "@/lib/landing";
import { countWord } from "@/lib/number";
import { ChevronRight, Wordmark } from "./icons";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const REDIRECT = `if(location.hash.indexOf("#${LINK_PREFIX}")===0)location.replace("/workspace"+location.hash)`;

type Size = { width: number; height: number; left: number; right: number; top: number; bottom: number; font: number };

const WIDE: Size = { width: 560, height: 300, left: 46, right: 18, top: 34, bottom: 44, font: 11 };
const NARROW: Size = { width: 340, height: 250, left: 40, right: 12, top: 40, bottom: 42, font: 10.5 };

function Curve({ data, size, className }: { data: LandingData; size: Size; className: string }) {
  const { width, height, left, right, top, bottom, font } = size;
  const x = (v: number) => left + (v / data.upper) * (width - left - right);
  const y = (p: number) => top + (1 - p) * (height - top - bottom);
  const path = data.curve
    .filter((point) => point.x <= data.upper)
    .map((point, i) => `${i === 0 ? "M" : "L"}${x(point.x).toFixed(1)},${y(point.y).toFixed(1)}`)
    .join("");
  const ticks: number[] = [];
  for (let v = 0; v <= data.upper; v += 5) ticks.push(v);
  const chances: Record<string, number> = { p90: 0.9, p50: 0.5, p10: 0.1 };
  const [directorate, operator] = data.references;
  const narrow = width < 400;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label={`Exceedance curve for ${data.name}: P90 ${data.stats[0].text}, P50 ${data.stats[1].text} and P10 ${data.stats[2].text} ${data.unit}. ${data.directorateChance}% of runs exceed the Directorate's ${directorate.text}.`}
      data-landing-chart={narrow ? "narrow" : "wide"}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <g key={p}>
          <line x1={left} x2={width - right} y1={y(p)} y2={y(p)} stroke="var(--line-2)" strokeWidth={1} />
          <text x={left - 8} y={y(p)} dy="0.32em" textAnchor="end" fontSize={font} fill="var(--ink-3)" className="num">
            {Math.round(p * 100)}%
          </text>
        </g>
      ))}
      {ticks.map((v) => (
        <text key={v} x={x(v)} y={height - bottom + 18} textAnchor="middle" fontSize={font} fill="var(--ink-3)" className="num">
          {v}
        </text>
      ))}
      <text x={left + (width - left - right) / 2} y={height - 6} textAnchor="middle" fontSize={font} fill="var(--ink-3)">
        STOIIP, {data.unit}
      </text>
      {data.references.map((reference) => (
        <line
          key={reference.key}
          x1={x(reference.value)}
          x2={x(reference.value)}
          y1={top - 6}
          y2={height - bottom}
          stroke="var(--ink-3)"
          strokeWidth={1}
          strokeDasharray="3 3"
          data-reference={reference.key}
        />
      ))}
      <text x={x(directorate.value) - 6} y={top - 22} textAnchor="end" fontSize={font} fill="var(--ink-2)">
        Directorate
      </text>
      <text x={x(directorate.value) - 6} y={top - 9} textAnchor="end" fontSize={font} fill="var(--ink-1)" className="num">
        {directorate.text}
      </text>
      <text x={x(operator.value) + 6} y={top - 22} fontSize={font} fill="var(--ink-2)">
        {narrow ? "2016 model" : "Operator's 2016 model"}
      </text>
      <text x={x(operator.value) + 6} y={top - 9} fontSize={font} fill="var(--ink-1)" className="num">
        {operator.text}
      </text>
      <path d={path} fill="none" stroke="var(--data)" strokeWidth={2} strokeLinejoin="round" />
      <circle cx={x(directorate.value)} cy={y(directorate.chance)} r={4.5} fill="var(--ground)" stroke="var(--ink-1)" strokeWidth={1.5} />
      <text x={x(directorate.value) + 9} y={y(directorate.chance)} dy="0.32em" fontSize={font} fill="var(--ink-1)" className="num">
        {data.directorateChance}%
      </text>
      {data.stats.map((stat) => (
        <g key={stat.key}>
          <circle cx={x(stat.value)} cy={y(chances[stat.key])} r={4} fill="var(--data)" stroke="var(--ground)" strokeWidth={2} />
          <text
            x={stat.key === "p10" ? x(stat.value) - 9 : x(stat.value) + 9}
            y={y(chances[stat.key])}
            dy="0.32em"
            textAnchor={stat.key === "p10" ? "end" : "start"}
            fontSize={font}
            fill="var(--ink-1)"
            className="num"
          >
            {stat.label} {stat.text}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function Landing({ data }: { data: LandingData }) {
  const [directorate] = data.references;
  return (
    <main className="mx-auto grid w-full max-w-[1240px] flex-1 items-center gap-10 px-4 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-14 lg:py-14">
      <script dangerouslySetInnerHTML={{ __html: REDIRECT }} />
      <div className="flex flex-col gap-6">
        <h1 className="m-0 text-ink-1">
          <Wordmark height={40} label="Poros" />
        </h1>
        <p className="m-0 max-w-[520px] text-[30px] leading-[1.15] font-medium text-ink-1" style={{ textWrap: "balance" }}>
          Put a number on the uncertainty.
        </p>
        <p className="m-0 max-w-[540px] text-[15px] leading-[1.6] text-ink-2" style={{ textWrap: "pretty" }}>
          Poros estimates how much oil a reservoir holds. You enter each uncertain input as a range, and it runs hundreds of thousands of simulations in your
          browser to give a low, middle and high case: the P90, P50 and P10. It shows which input drives the spread, and keeps every case in a link that
          reproduces it exactly.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/workspace" className="cta h-[40px] px-5 text-[14px]" data-landing-cta>
            Open the workspace
            <ChevronRight />
          </Link>
          <Link href="/methods#volve" className="text-[13px] underline decoration-line-5 underline-offset-4">
            Where the Volve inputs come from
          </Link>
        </div>
        <ul className="m-0 mt-2 grid max-w-[600px] list-none gap-4 border-t border-line-1 p-0 pt-6 sm:grid-cols-3" data-landing-evidence>
          <li className="flex flex-col gap-1.5">
            <span className="num text-[13px] text-ink-1">
              {data.fixtures} tests, {data.checks} checks
            </span>
            <span className="text-[12.5px] leading-[1.5] text-ink-3">
              {capital(countWord(data.studies))} published field studies, a separate Python check and exact answers, rerun live on the{" "}
              <Link href="/benchmarks" className="underline decoration-line-5 underline-offset-4">
                Benchmarks
              </Link>{" "}
              page.
            </span>
          </li>
          <li className="flex flex-col gap-1.5">
            <span className="num text-[13px] text-ink-1">Bit for bit</span>
            <span className="text-[12.5px] leading-[1.5] text-ink-3">
              A case link holds every input and the seed, so the same browser engine gives the same numbers anywhere.
            </span>
          </li>
          <li className="flex flex-col gap-1.5">
            <span className="num text-[13px] text-ink-1">In your browser</span>
            <span className="text-[12.5px] leading-[1.5] text-ink-3">Every run happens in a Web Worker on your device. Nothing is sent to a server.</span>
          </li>
        </ul>
      </div>

      <figure className="card m-0 flex min-w-0 flex-col" data-landing-volve>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line-1 px-5 py-4">
          <span className="text-[15px] font-medium text-ink-1">{data.name}</span>
          <span className="text-[12px] text-ink-3">Equinor open data, Norwegian North Sea</span>
        </div>
        <div className="grid grid-cols-3 gap-2 px-5 pt-5" data-landing-stats>
          {data.stats.map((stat) => (
            <div key={stat.key} className="flex flex-col gap-1" data-landing-stat={stat.key}>
              <span className="text-[12px] text-ink-3">{stat.label}</span>
              <span className={`num leading-none text-ink-1 ${stat.key === "p50" ? "text-[34px]" : "text-[24px]"}`}>{stat.text}</span>
            </div>
          ))}
        </div>
        <p className="m-0 px-5 pt-2 text-[12px] text-ink-3">{data.unit}, stock-tank oil initially in place</p>
        <div className="px-3 pt-3 pb-1">
          <Curve data={data} size={WIDE} className="hidden h-auto w-full sm:block" />
          <Curve data={data} size={NARROW} className="block h-auto w-full sm:hidden" />
        </div>
        <figcaption className="border-t border-line-1 px-5 py-4 text-[12.5px] leading-[1.55] text-ink-2" style={{ textWrap: "pretty" }}>
          {data.runs} {data.sampling} runs, with inputs from Equinor&apos;s map and simulation model of the field and Statoil&apos;s 1993 report on the
          discovery well. The Norwegian Offshore Directorate lists <span className="num text-ink-1">{directorate.text}</span> {data.unit} in place:{" "}
          {data.directorateChance}% of runs exceed it.{" "}
          <Link href="/methods#volve" className="underline decoration-line-5 underline-offset-4">
            Inputs and sources
          </Link>
        </figcaption>
      </figure>
    </main>
  );
}
