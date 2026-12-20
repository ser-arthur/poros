"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { scaleLinear } from "d3-scale";
import { ENGINE_VERSION, FIXTURES, formatNumber, formatPercent, type Fixture, type Verdict } from "@poros/engine";
import {
  CODE_ONLY_FIXTURES,
  NOTES,
  PAGE_FIXTURES,
  PAGE_GROUPS,
  SOURCES,
  SUMMARIES,
  TITLES,
  allowedText,
  bandText,
  differenceText,
  expectedLabel,
  fixtureUnit,
  groupFixtureIds,
  outcomeText,
  runsText,
  shortVerdictLabel,
  statisticLabel,
  totals,
  verdictLabel,
  viewFixture,
  warningSentence,
  type FixtureView,
} from "@/lib/benchmarks";
import { countWord } from "@/lib/number";
import { workerRunner } from "@/lib/runner";
import { BENCHMARKS_DOCUMENT } from "@/lib/site";
import { ChartFigure, ExportContext, Tooltip, tick } from "./charts/frame";
import { Check, ChevronDown, Cross, Spinner } from "./icons";

const word = countWord;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const LEADS: Readonly<Record<string, ReactNode>> = {
  published:
    "Published Monte Carlo studies of real fields, rerun from the inputs their authors give. A check passes when Poros lands within the margin shown, which allows for how precisely each study reports its results.",
  independent: "The same case worked out twice, by two programs written separately, in different languages.",
  exact: "Cases whose answer is known without simulating, from arithmetic or a formula. Poros has to land on it.",
};

const MORE_LEAD =
  "These two papers report figures that their own inputs cannot produce. Poros and the separate Python implementation agree with each other here, and each test says what is wrong with the published figure.";

function titleOf(fixture: Fixture): string {
  return TITLES[fixture.id] ?? fixture.title;
}

export function Benchmarks() {
  const [views, setViews] = useState<Record<string, FixtureView>>({});
  const [active, setActive] = useState<string | null>(PAGE_FIXTURES[0].id);

  useEffect(() => {
    let cancelled = false;
    const runner = workerRunner();
    (async () => {
      for (const fixture of PAGE_FIXTURES) {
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

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col px-4 py-8 sm:px-8">
      <div className="flex w-full max-w-[920px] flex-col gap-7">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="m-0 text-[26px] font-medium">Benchmarks</h1>
            <p className="m-0 mt-1.5 max-w-[720px] text-ink-2" style={{ textWrap: "pretty" }}>
              How do you know the numbers are right? Each time this page opens, it reruns {word(PAGE_FIXTURES.length)} tests in your browser, on the same engine
              the workspace uses. They answer three questions.
            </p>
          </div>
          <ol className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-3 sm:gap-2" aria-label="The three questions" data-benchmark-questions>
            {PAGE_GROUPS.map((group, i) => {
              const count = groupFixtureIds(group).length;
              return (
                <li key={group.id} className="flex">
                  <a
                    href={`#${group.id}`}
                    className="flex w-full items-baseline gap-2.5 rounded-[12px] border border-line-2 px-3.5 py-2.5 no-underline hover:border-line-4 sm:flex-col sm:gap-1 sm:py-3"
                  >
                    <span className="num text-[12px] text-ink-3">{i + 1}</span>
                    <span className="flex-1 text-[14px] leading-[1.35] text-ink-1">{group.question}</span>
                    <span className="shrink-0 text-[12px] text-ink-3">
                      {capital(word(count))} {count === 1 ? "test" : "tests"}
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
          <Status views={views} active={active} />
        </div>

        {PAGE_GROUPS.map((group, i) => (
          <section key={group.id} aria-labelledby={group.id} className="flex scroll-mt-6 flex-col gap-4 border-t border-line-1 pt-7" data-group={group.id}>
            <div className="flex flex-col gap-1.5">
              <h2 id={group.id} className="m-0 text-[19px] font-medium">
                <span className="num text-ink-3">{i + 1}.</span> {group.question}
              </h2>
              <p className="m-0 max-w-[720px] text-ink-2" style={{ textWrap: "pretty" }}>
                {LEADS[group.id]}
              </p>
            </div>
            {group.fixtures.map((id) => (
              <TestCard key={id} id={id} view={views[id]} running={active === id} />
            ))}
            {group.more && (
              <>
                <div className="mt-2 flex flex-col gap-1.5">
                  <h3 className="m-0 text-[16px] font-medium">{group.more.heading}</h3>
                  <p className="m-0 max-w-[720px] text-ink-2" style={{ textWrap: "pretty" }}>
                    {MORE_LEAD}
                  </p>
                </div>
                {group.more.fixtures.map((id) => (
                  <TestCard key={id} id={id} view={views[id]} running={active === id} level={4} />
                ))}
              </>
            )}
          </section>
        ))}

        <p className="m-0 max-w-[720px] border-t border-line-1 pt-5 text-[13px] text-ink-3" style={{ textWrap: "pretty" }} data-code-only>
          The code runs {word(CODE_ONLY_FIXTURES.length)} more tests on every change, left off this page because they concern Poros&apos;s own past: the
          inputs of the calculator it was rebuilt from, and the course case it began with.{" "}
          <a href={BENCHMARKS_DOCUMENT} className="underline decoration-line-5 underline-offset-4">
            The list of all {word(FIXTURES.length)}
          </a>{" "}
          is with the code.
        </p>
      </div>
    </main>
  );
}

function Status({ views, active }: { views: Record<string, FixtureView>; active: string | null }) {
  const done = Object.values(views);
  const sum = totals(done);
  const total = PAGE_FIXTURES.length;
  const finished = active === null && done.length === total;
  const unexpected = total - sum.matching;
  let icon = <Spinner />;
  let text = `Running the tests in your browser: ${done.length} of ${total} finished.`;
  if (finished && unexpected === 0) {
    icon = <Check style={{ color: "var(--good)" }} />;
    text = `All ${word(total)} tests ran just now in this browser, on engine ${ENGINE_VERSION}. ${sum.pass} of ${sum.checks} checks pass.`;
    if (sum.disagree > 0) text += ` The other ${sum.disagree} disagree with a published figure, and each test says why.`;
  } else if (finished) {
    icon = <Cross style={{ color: "var(--bad)" }} />;
    text = `${capital(word(unexpected))} of ${word(total)} tests did not give the result recorded for them: ${sum.pass} checks pass, ${sum.disagree} disagree with a published figure and ${sum.fail} fail. Engine ${ENGINE_VERSION}.`;
  }
  return (
    <div
      className="flex items-start gap-2.5 rounded-[12px] border border-line-2 px-3.5 py-3 text-[13px] text-ink-2"
      role="status"
      data-benchmark-status={finished ? "done" : "running"}
    >
      <span className="mt-[1px] shrink-0">{icon}</span>
      <span>{text}</span>
    </div>
  );
}

function VerdictBadge({ verdict }: { verdict: Verdict }) {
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
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" data-verdict={verdict} title={verdictLabel(verdict)}>
      {icon}
      {shortVerdictLabel(verdict)}
    </span>
  );
}

function Outcome({ view, running }: { view?: FixtureView; running: boolean }) {
  if (!view)
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-3" data-outcome={running ? "running" : "waiting"}>
        {running && <Spinner size={13} />}
        {running ? "Running" : "Waiting"}
      </span>
    );
  const text = outcomeText(view);
  const verdict: Verdict = view.error ? "FAIL" : view.verdict;
  const icon =
    verdict === "PASS" ? (
      <Check size={14} style={{ color: "var(--good)" }} />
    ) : verdict === "FAIL" ? (
      <Cross size={14} style={{ color: "var(--bad)" }} />
    ) : (
      <span aria-hidden="true" className="num text-[14px] leading-none text-ink-1">
        ≠
      </span>
    );
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line-2 px-2.5 py-1 text-[12.5px] text-ink-1"
      data-outcome={verdict}
    >
      {icon}
      {text}
    </span>
  );
}

function SourceText({ fixture }: { fixture: Fixture }) {
  const source = SOURCES[fixture.id];
  if (source?.href)
    return (
      <a href={source.href} className="underline decoration-line-5 underline-offset-4" target="_blank" rel="noreferrer">
        {source.label}
      </a>
    );
  return <>{source?.label ?? fixture.source}</>;
}

function TestCard({ id, view, running, level = 3 }: { id: string; view?: FixtureView; running: boolean; level?: 3 | 4 }) {
  const fixture = PAGE_FIXTURES.find((entry) => entry.id === id)!;
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const detailId = useId();
  const unit = fixtureUnit(fixture);
  const evidence = [...new Set(fixture.checks.map((check) => check.evidence).filter((text): text is string => Boolean(text)))];
  const expectedWarnings = fixture.expectedWarnings ?? [];
  const ranks = unit === "rank correlation";
  const Heading = level === 3 ? "h3" : "h4";
  return (
    <article className="card flex flex-col" aria-labelledby={headingId} data-fixture={fixture.id}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5">
        <div className="min-w-0 flex-[1_1_300px]">
          <Heading id={headingId} className="m-0 text-[15px] font-medium text-ink-1">
            {titleOf(fixture)}
          </Heading>
          <p className="m-0 mt-1 text-[12.5px] text-ink-3" style={{ textWrap: "pretty" }}>
            <SourceText fixture={fixture} />
          </p>
        </div>
        <Outcome view={view} running={running} />
      </div>
      <p className="m-0 max-w-[760px] px-4 pt-2.5 text-[13.5px] text-ink-2 sm:px-5" style={{ textWrap: "pretty" }}>
        {SUMMARIES[fixture.id]}
      </p>
      <p className="m-0 px-4 pt-3 text-[12px] text-ink-3 sm:px-5">
        {ranks ? "Rank correlations" : `Values in ${unit}`}, {runsText(fixture)}.
      </p>
      <div className="overflow-x-auto px-2 pt-1 sm:px-3">
        <table className="data-table" style={{ maxWidth: 700 }} data-checks>
          <caption className="sr-only">
            Checks for {titleOf(fixture)}, {ranks ? "as rank correlations" : `in ${unit}`}
          </caption>
          <thead>
            <tr>
              <th scope="col">{ranks ? "Pair" : "Check"}</th>
              <th scope="col">{expectedLabel(fixture)}</th>
              <th scope="col">Poros</th>
              <th scope="col" className="hidden sm:table-cell">
                Difference
              </th>
              <th scope="col" className="hidden sm:table-cell">
                Allowed
              </th>
              <th scope="col" style={{ textAlign: "left" }}>
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {fixture.checks.map((check, i) => {
              const result = view?.checks[i];
              const words = check.band.kind === "interval" || (check.band.kind === "relative" && check.band.tolerance < 1e-6);
              return (
                <tr key={i}>
                  <td className="text text-ink-1">{statisticLabel(check.statistic)}</td>
                  <td>{formatNumber(check.expected)}</td>
                  <td data-engine>{result ? formatNumber(result.engine) : <span className="text-ink-3">…</span>}</td>
                  <td className="hidden sm:table-cell">{result ? differenceText(result) : ""}</td>
                  <td className={words ? "text hidden sm:table-cell" : "hidden sm:table-cell"}>{allowedText(check.band)}</td>
                  <td className="text" style={{ textAlign: "left" }}>
                    {result ? <VerdictBadge verdict={result.verdict} /> : <span className="text-ink-3">{running ? "running" : "waiting"}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {view?.error && <p className="message mx-4 mt-3 sm:mx-5">{view.error}</p>}
      {expectedWarnings.length > 0 && view && !view.error && (
        <p className="m-0 px-4 pt-2.5 text-[12.5px] text-ink-3 sm:px-5" data-expected-warnings>
          {expectedWarnings.map((rule) => warningSentence(rule, view.warnings.includes(rule))).join(" ")}
        </p>
      )}
      {evidence.map((text, i) => (
        <div key={i} className="mx-4 mt-3 rounded-[12px] border border-line-4 px-3.5 py-3 sm:mx-5 sm:max-w-[680px]" data-evidence>
          <div className="text-[12px] font-medium text-ink-1">Why it disagrees</div>
          <p className="m-0 mt-1 text-[13px] text-ink-2" style={{ textWrap: "pretty" }}>
            {text}
          </p>
        </div>
      ))}
      <div className="px-4 pt-2.5 pb-3.5 sm:px-5">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-[12.5px] text-ink-2 underline decoration-line-5 underline-offset-4 hover:text-ink-1"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Hide the details" : "Show the details"}
          <ChevronDown style={{ transform: open ? "rotate(180deg)" : undefined }} />
        </button>
      </div>
      {open && <Detail id={detailId} fixture={fixture} view={view} />}
    </article>
  );
}

function Detail({ id, fixture, view }: { id: string; fixture: Fixture; view?: FixtureView }) {
  const source = SOURCES[fixture.id];
  return (
    <div id={id} className="flex flex-col gap-4 border-t border-line-1 px-4 py-4 sm:px-5" data-detail={fixture.id}>
      <p className="m-0 text-[12.5px] text-ink-3">
        Test <span className="num">{fixture.id}</span>: seed {fixture.case.simulation.seed},{" "}
        {fixture.case.simulation.sampling === "lhs" ? "Latin Hypercube" : "Monte Carlo"} sampling.
      </p>
      {view && !view.error ? (
        <ExportContext.Provider
          value={{ caseName: `${fixture.id}: ${titleOf(fixture)}`, lines: [source?.label ?? fixture.source, `Poros engine ${ENGINE_VERSION}.`] }}
        >
          <ComparisonChart fixture={fixture} view={view} />
        </ExportContext.Provider>
      ) : (
        <p className="message text-ink-3">{view?.error ?? "Waiting for the engine."}</p>
      )}
      {(NOTES[fixture.id] ?? []).length > 0 && (
        <ul className="m-0 flex max-w-[760px] flex-col gap-2 pl-5 text-[13px] text-ink-2">
          {(NOTES[fixture.id] ?? []).map((note, i) => (
            <li key={i} style={{ textWrap: "pretty" }}>
              {note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ComparisonChart({ fixture, view }: { fixture: Fixture; view: FixtureView }) {
  const unit = fixtureUnit(fixture);
  return (
    <ChartFigure
      id="benchmark-comparison"
      title="Expected, Python and Poros"
      subtitle={`Each check's allowed band around the expected value, with the Python result and this run of Poros, ${unit === "rank correlation" ? "as rank correlations" : `in ${unit}`}.`}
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
            Python
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden="true">
              <circle cx="7" cy="7" r="5" fill="var(--data)" />
            </svg>
            Poros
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
              <th scope="col">Python</th>
              <th scope="col">Poros</th>
              <th scope="col">Poros against expected</th>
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
              `${statisticLabel(check.statistic)}: expected ${formatNumber(check.expected)}, Python ${formatNumber(check.reference)}, Poros ${formatNumber(check.engine)}, ${verdictLabel(check.verdict)}`,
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
          <div className="num">Python {formatNumber(view.checks[hover].reference)}</div>
          <div className="num">Poros {formatNumber(view.checks[hover].engine)}</div>
          <div className="num text-ink-3">
            Band {formatNumber(view.checks[hover].low)} to {formatNumber(view.checks[hover].high)}
          </div>
        </Tooltip>
      )}
    </div>
  );
}
