"use client";

import { useEffect, useMemo, useState } from "react";
import { scaleLinear } from "d3-scale";
import { ENGINE_VERSION, FIXTURES, formatNumber, formatPercent, type Fixture, type Verdict } from "@poros/engine";
import {
  NOTES,
  SOURCES,
  TIERS,
  bandText,
  expectedVerdict,
  fixtureUnit,
  runsText,
  statisticLabel,
  tierCount,
  totals,
  verdictLabel,
  viewFixture,
  warningText,
  type CheckView,
  type FixtureView,
  type TierFilter,
} from "@/lib/benchmarks";
import { workerRunner } from "@/lib/runner";
import { ChartFigure, ExportContext, Tooltip, tick } from "./charts/frame";
import { Check, Cross, Spinner } from "./icons";

const DEFAULT_DETAIL = "T4-THANDER";

export function Benchmarks() {
  const [views, setViews] = useState<Record<string, FixtureView>>({});
  const [active, setActive] = useState<string | null>(FIXTURES[0].id);
  const [tier, setTier] = useState<TierFilter>("all");
  const [detail, setDetail] = useState(DEFAULT_DETAIL);

  useEffect(() => {
    let cancelled = false;
    const runner = workerRunner();
    (async () => {
      for (const fixture of FIXTURES) {
        if (cancelled) return;
        setActive(fixture.id);
        try {
          const outcome = await runner.run(fixture.case);
          if (!cancelled) setViews((all) => ({ ...all, [fixture.id]: viewFixture(fixture, outcome) }));
        } catch (error) {
          if (!cancelled)
            setViews((all) => ({
              ...all,
              [fixture.id]: { id: fixture.id, verdict: "FAIL", checks: [], warnings: [], matches: false, error: (error as Error).message },
            }));
        }
      }
      if (!cancelled) setActive(null);
    })().finally(() => runner.dispose());
    return () => {
      cancelled = true;
      runner.dispose();
    };
  }, []);

  const done = Object.values(views);
  const sum = totals(done);
  const visible = FIXTURES.filter((fixture) => tier === "all" || fixture.tier === tier);
  const selected = FIXTURES.find((fixture) => fixture.id === detail) ?? FIXTURES[0];

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 py-8 sm:px-8">
      <div>
        <h1 className="m-0 text-[26px] font-medium">Benchmarks</h1>
        <p className="m-0 mt-1.5 max-w-[720px] text-ink-2" style={{ textWrap: "pretty" }}>
          Ten fixtures check the engine against exact answers, an independent NumPy reference and published studies. Every verdict carries its evidence.
        </p>
      </div>

      <div
        className="flex items-start gap-2.5 rounded-[12px] border border-line-2 px-3.5 py-3 text-[13px] text-ink-2"
        role="status"
        data-benchmark-status={active === null && done.length === FIXTURES.length ? "done" : "running"}
      >
        {active ? <Spinner /> : sum.matching === FIXTURES.length ? <Check style={{ color: "var(--good)" }} /> : <Cross style={{ color: "var(--bad)" }} />}
        <span>
          {active
            ? `Running ${active} in your browser, ${done.length + 1} of ${FIXTURES.length}.`
            : `${sum.matching} of ${FIXTURES.length} fixtures return their expected verdicts: ${sum.pass} checks pass, ${sum.disagree} disagree with their publications and ${sum.fail} fail. Engine ${ENGINE_VERSION}, run just now in this browser.`}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter by tier" className="seg max-w-full overflow-x-auto">
          {TIERS.map((entry) => (
            <button key={String(entry.id)} type="button" aria-pressed={tier === entry.id} onClick={() => setTier(entry.id)}>
              {entry.label} <span className="num text-ink-3">{tierCount(entry.id)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-[12px] text-ink-2">
          <VerdictBadge verdict="PASS" />
          <VerdictBadge verdict="FAIL" />
          <VerdictBadge verdict="DISAGREES WITH PUBLICATION" />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="data-table min-w-[900px]" data-benchmark-table>
          <caption className="px-3.5 pt-3.5 text-[14px] font-medium text-ink-1">Fixtures</caption>
          <thead>
            <tr>
              <th scope="col">Fixture</th>
              <th scope="col" style={{ textAlign: "left" }}>
                Checks
              </th>
              <th scope="col">Expected</th>
              <th scope="col">NumPy reference</th>
              <th scope="col">Engine</th>
              <th scope="col">Band</th>
              <th scope="col" style={{ textAlign: "left" }}>
                Verdict
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((fixture) => (
              <FixtureRow
                key={fixture.id}
                fixture={fixture}
                view={views[fixture.id]}
                running={active === fixture.id}
                selected={detail === fixture.id}
                onSelect={() => setDetail(fixture.id)}
              />
            ))}
          </tbody>
        </table>
      </div>

      <Detail fixture={selected} view={views[selected.id]} />
    </main>
  );
}

function VerdictBadge({ verdict, suffix }: { verdict: Verdict; suffix?: string }) {
  const icon =
    verdict === "PASS" ? (
      <Check size={13} style={{ color: "var(--good)" }} />
    ) : verdict === "FAIL" ? (
      <Cross size={13} style={{ color: "var(--bad)" }} />
    ) : (
      <span aria-hidden="true" className="num text-[13px] leading-none text-ink-1">
        ≠
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" data-verdict={verdict}>
      {icon}
      {verdictLabel(verdict)}
      {suffix ? ` ${suffix}` : ""}
    </span>
  );
}

function checkLine(check: { statistic: CheckView["statistic"] }, value: number): string {
  return `${statisticLabel(check.statistic)} ${formatNumber(value)}`;
}

function FixtureRow({
  fixture,
  view,
  running,
  selected,
  onSelect,
}: {
  fixture: Fixture;
  view?: FixtureView;
  running: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const lines = (render: (check: Fixture["checks"][number], i: number) => string) => fixture.checks.map((check, i) => <div key={i}>{render(check, i)}</div>);
  const expectedWarnings = fixture.expectedWarnings ?? [];
  return (
    <tr data-fixture={fixture.id} aria-current={selected ? "true" : undefined}>
      <td className="align-top">
        <button
          type="button"
          className="num border-0 bg-transparent p-0 text-left text-[12px] text-ink-1 underline decoration-line-5 underline-offset-4 hover:decoration-ink-1"
          onClick={onSelect}
          aria-label={`Show the details of ${fixture.id}`}
        >
          {fixture.id}
        </button>
      </td>
      <td className="text align-top" style={{ textAlign: "left", whiteSpace: "normal" }}>
        <div className="text-ink-1">{fixture.title}</div>
        <div className="text-[11.5px] text-ink-3">
          {fixtureUnit(fixture)}, {runsText(fixture)}
        </div>
      </td>
      <td className="align-top">{lines((check) => checkLine(check, check.expected))}</td>
      <td className="align-top">{lines((check) => formatNumber(check.reference))}</td>
      <td className="align-top" data-engine>
        {view ? (
          view.error ? (
            <span className="text">{view.error}</span>
          ) : (
            view.checks.map((check, i) => <div key={i}>{formatNumber(check.engine)}</div>)
          )
        ) : (
          <span className="text text-ink-3">{running ? "running" : "waiting"}</span>
        )}
      </td>
      <td className="align-top">{lines((check) => bandText(check.band))}</td>
      <td className="text align-top" style={{ textAlign: "left" }}>
        {view && !view.error ? (
          <div className="flex flex-col gap-0.5">
            {view.checks.map((check, i) => (
              <VerdictBadge key={i} verdict={check.verdict} suffix={fixture.checks.length > 1 ? statisticLabel(check.statistic) : undefined} />
            ))}
            {expectedWarnings.map((rule) => (
              <span key={rule} className="text-[11.5px] text-ink-3">
                {warningText(rule)} {view.warnings.includes(rule) ? "fired, as expected" : "missing"}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-ink-3">expected {verdictLabel(expectedVerdict(fixture)).toLowerCase()}</span>
        )}
      </td>
    </tr>
  );
}

function Detail({ fixture, view }: { fixture: Fixture; view?: FixtureView }) {
  const source = SOURCES[fixture.id];
  const evidence = [...new Set(fixture.checks.map((check) => check.evidence).filter((text): text is string => Boolean(text)))];
  const unit = fixtureUnit(fixture);
  return (
    <section aria-labelledby="fixture-detail" className="card flex flex-col gap-4 p-4 sm:p-5" data-detail={fixture.id}>
      <div>
        <h2 id="fixture-detail" className="m-0 text-[17px] font-medium">
          <span className="num">{fixture.id}</span>: {fixture.title}
        </h2>
        <p className="m-0 mt-1 text-[12.5px] text-ink-3">
          {source?.href ? (
            <a href={source.href} className="underline decoration-line-5 underline-offset-4" target="_blank" rel="noreferrer">
              {source.label}
            </a>
          ) : (
            (source?.label ?? fixture.source)
          )}
          . {unit === "rank correlation" ? "Rank correlations" : `Values in ${unit}`}, {runsText(fixture)}, seed {fixture.case.simulation.seed},{" "}
          {fixture.case.simulation.sampling === "lhs" ? "Latin Hypercube" : "Monte Carlo"}.
        </p>
      </div>
      {view && !view.error ? (
        <ExportContext.Provider
          value={{ caseName: `${fixture.id}: ${fixture.title}`, lines: [source?.label ?? fixture.source, `Poros engine ${ENGINE_VERSION}.`] }}
        >
          <ComparisonChart fixture={fixture} view={view} />
        </ExportContext.Provider>
      ) : (
        <p className="message text-ink-3">{view?.error ?? "Waiting for the engine."}</p>
      )}
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
        {(NOTES[fixture.id] ?? []).map((note, i) => (
          <p key={i} className="m-0 rounded-[12px] border border-line-2 p-3.5 text-[13px] text-ink-2" style={{ textWrap: "pretty" }}>
            {note}
          </p>
        ))}
        {evidence.map((text, i) => (
          <div key={`e${i}`} className="rounded-[12px] border border-line-4 p-3.5" data-evidence>
            <div className="text-[12px] font-medium text-ink-1">Evidence for the disagreement</div>
            <p className="m-0 mt-1 text-[13px] text-ink-2" style={{ textWrap: "pretty" }}>
              {text}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function ComparisonChart({ fixture, view }: { fixture: Fixture; view: FixtureView }) {
  const unit = fixtureUnit(fixture);
  return (
    <ChartFigure
      id="benchmark-comparison"
      title="Expected against engine and reference"
      subtitle={`Each check's band around the expected value, with the NumPy reference and this run of the engine. ${unit === "rank correlation" ? "Rank correlation." : unit}`}
      height={view.checks.length * 46 + 46}
      controls={
        <div className="flex flex-wrap gap-3.5 text-[12px] text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden="true">
              <circle cx="7" cy="7" r="5" fill="none" stroke="var(--ink-1)" strokeWidth="1.6" />
            </svg>
            Expected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden="true">
              <rect x="3" y="3" width="8" height="8" fill="var(--ink-3)" />
            </svg>
            NumPy reference
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden="true">
              <circle cx="7" cy="7" r="5" fill="var(--data)" />
            </svg>
            Engine
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4 rounded-[2px]" style={{ background: "var(--band)" }} aria-hidden="true" />
            Band
          </span>
        </div>
      }
      table={
        <table className="data-table">
          <caption>Every check at full precision</caption>
          <thead>
            <tr>
              <th scope="col">Statistic</th>
              <th scope="col">Expected</th>
              <th scope="col">Reference</th>
              <th scope="col">Engine</th>
              <th scope="col">Engine against expected</th>
              <th scope="col">Band</th>
              <th scope="col">Verdict</th>
              <th scope="col">Expected verdict</th>
            </tr>
          </thead>
          <tbody>
            {view.checks.map((check, i) => (
              <tr key={i}>
                <td className="text">{statisticLabel(check.statistic)}</td>
                <td>{check.expected.toPrecision(8)}</td>
                <td>{check.reference.toPrecision(8)}</td>
                <td>{check.engine.toPrecision(8)}</td>
                <td>{check.statistic.startsWith("rank:") ? formatNumber(check.engine - check.expected) : signedPercentText(check.difference)}</td>
                <td>{bandText(check.band)}</td>
                <td className="text">{verdictLabel(check.verdict)}</td>
                <td className="text">{verdictLabel(check.expectedVerdict)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {(width) => <ComparisonPlot view={view} width={width - 24} />}
    </ChartFigure>
  );
}

function signedPercentText(share: number): string {
  if (share === 0) return "0%";
  return `${share > 0 ? "+" : "−"}${formatPercent(Math.abs(share))}`;
}

function ComparisonPlot({ view, width }: { view: FixtureView; width: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const narrow = width < 520;
  const row = 46;
  const m = { left: narrow ? 84 : 120, right: narrow ? 92 : 170, top: 10, bottom: 30 };
  const height = m.top + view.checks.length * row + m.bottom;
  const domain = useMemo(() => {
    const values = view.checks.flatMap((check) => [check.expected, check.reference, check.engine, check.low, check.high]).filter(Number.isFinite);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
    return [lo - pad, hi + pad] as [number, number];
  }, [view]);
  const x = scaleLinear()
    .domain(domain)
    .nice(narrow ? 4 : 6)
    .range([m.left, width - m.right]);
  const ticks = x.ticks(narrow ? 4 : 6);
  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        className="block"
        role="img"
        aria-label={view.checks
          .map(
            (check) =>
              `${statisticLabel(check.statistic)}: expected ${formatNumber(check.expected)}, reference ${formatNumber(check.reference)}, engine ${formatNumber(check.engine)}, ${verdictLabel(check.verdict)}`,
          )
          .join("; ")}
        onPointerLeave={() => setHover(null)}
      >
        <g stroke="var(--grid)">
          {ticks.map((t) => (
            <path key={t} d={`M${x(t)} ${m.top}V${height - m.bottom}`} />
          ))}
        </g>
        {view.checks.map((check, i) => {
          const cy = m.top + i * row + row / 2;
          const bandWidth = Math.max(x(check.high) - x(check.low), 2);
          return (
            <g key={i} onPointerEnter={() => setHover(i)}>
              <rect x={0} y={cy - row / 2} width={width} height={row} fill="transparent" />
              <text x={m.left - 12} y={cy + 4} textAnchor="end" style={{ fontSize: 12.5, fill: "var(--ink-1)" }}>
                {statisticLabel(check.statistic)}
              </text>
              <rect x={x(check.low)} y={cy - 10} width={bandWidth} height={20} rx={2} fill="var(--band)" />
              {check.verdict === "DISAGREES WITH PUBLICATION" && (
                <path d={`M${x(check.expected)} ${cy}H${x(check.reference)}`} stroke="var(--ink-3)" strokeDasharray="3 3" />
              )}
              <rect x={x(check.reference) - 4} y={cy - 4} width={8} height={8} fill="var(--ink-3)" />
              <circle cx={x(check.engine)} cy={cy} r={5} fill="var(--data)" stroke="var(--ground)" strokeWidth={1.5} />
              <circle cx={x(check.expected)} cy={cy} r={8} fill="none" stroke="var(--ink-1)" strokeWidth={1.6} />
              <g transform={`translate(${width - m.right + 14} ${cy + 4})`} style={{ fontSize: 12, fill: "var(--ink-2)" }}>
                <text>{narrow ? (check.verdict === "PASS" ? "Pass" : check.verdict === "FAIL" ? "Fail" : "Disagrees") : verdictLabel(check.verdict)}</text>
              </g>
            </g>
          );
        })}
        <path d={`M${m.left} ${height - m.bottom}H${width - m.right}`} stroke="var(--axis)" />
        <g className="axis-text" textAnchor="middle">
          {ticks.map((t) => (
            <text key={t} x={x(t)} y={height - 10}>
              {tick(t)}
            </text>
          ))}
        </g>
      </svg>
      {hover !== null && view.checks[hover] && (
        <Tooltip x={x(view.checks[hover].engine)} y={m.top + hover * row} width={width}>
          <div className="text-ink-3">{statisticLabel(view.checks[hover].statistic)}</div>
          <div className="num">Expected {formatNumber(view.checks[hover].expected)}</div>
          <div className="num">Reference {formatNumber(view.checks[hover].reference)}</div>
          <div className="num">Engine {formatNumber(view.checks[hover].engine)}</div>
          <div className="num text-ink-3">
            Band {formatNumber(view.checks[hover].low)} to {formatNumber(view.checks[hover].high)}
          </div>
        </Tooltip>
      )}
    </div>
  );
}
