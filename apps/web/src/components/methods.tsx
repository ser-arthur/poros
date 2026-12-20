import type { ReactNode } from "react";
import { ENGINE_VERSION, PRESETS, UNITS, VOLVE_CASE, formatCount, type PresetId } from "@poros/engine";
import { TERMS, TERM_IDS, type TermId } from "@/lib/explainers";
import { VOLVE_REFERENCES, VOLVE_RESULT, VOLVE_SOURCES, volveRows } from "@/lib/volve";

const SECTIONS = [
  { id: "model", label: "The model" },
  { id: "volve", label: "The Volve case" },
  { id: "distributions", label: "Distributions" },
  { id: "limits", label: "Physical limits" },
  { id: "units", label: "Units and constants" },
  { id: "sampling", label: "Sampling" },
  { id: "correlation", label: "Correlation" },
  { id: "statistics", label: "Statistics" },
  { id: "sensitivity", label: "Sensitivity" },
  { id: "validation", label: "Validation" },
  { id: "reproducibility", label: "Reproducibility" },
  { id: "terms", label: "Terms" },
  { id: "sources", label: "Sources" },
] as const;

const TERM_SECTION: Readonly<Record<TermId, string>> = {
  lhs: "sampling",
  mc: "sampling",
  seed: "sampling",
  runs: "sampling",
  percentiles: "statistics",
  exceedance: "statistics",
  ratio: "statistics",
  swanson: "statistics",
  limits: "limits",
  correlation: "correlation",
  "gross-thickness": "model",
  tornado: "sensitivity",
  contribution: "sensitivity",
  convergence: "statistics",
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex scroll-mt-6 flex-col gap-3 border-t border-line-1 pt-7">
      <h2 id={id} className="m-0 text-[19px] font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

function P({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 max-w-[720px] text-ink-2" style={{ textWrap: "pretty" }}>
      {children}
    </p>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <code className="num block w-fit max-w-full overflow-x-auto rounded-[10px] border border-line-2 px-3.5 py-2.5 text-[13px] text-ink-1">{children}</code>
  );
}

function Items({ items }: { items: [string, ReactNode][] }) {
  return (
    <ul className="m-0 flex max-w-[760px] list-none flex-col gap-2.5 p-0">
      {items.map(([lead, body]) => (
        <li key={lead} className="text-ink-2" style={{ textWrap: "pretty" }}>
          <span className="font-medium text-ink-1">{lead}.</span> {body}
        </li>
      ))}
    </ul>
  );
}

function Table({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption?: string }) {
  return (
    <div className="max-w-full overflow-x-auto rounded-[12px] border border-line-2">
      <table className="data-table">
        {caption && <caption className="px-3 pt-3">{caption}</caption>}
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" style={{ textAlign: "left" }}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j === 0 ? "text text-ink-1" : "text"} style={{ textAlign: "left", whiteSpace: "normal" }}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const M = ({ children }: { children: ReactNode }) => <span className="num text-ink-1">{children}</span>;

function presetRows() {
  return (Object.keys(PRESETS) as PresetId[]).map((id) => {
    const preset = PRESETS[id];
    return [
      preset.label,
      UNITS[preset.inputs.area].label,
      UNITS[preset.inputs.length].label,
      UNITS[preset.inputs.fvf].label,
      UNITS[preset.inputs.density].label,
      UNITS[preset.volume].label,
      preset.standardConditions,
    ];
  });
}

export function Methods() {
  return (
    <div className="mx-auto flex w-full max-w-[1240px] gap-10 px-4 py-8 sm:px-8">
      <nav
        aria-label="On this page"
        className="sticky top-[calc(var(--site-header-h,0px)+24px)] hidden h-fit w-[200px] shrink-0 flex-col gap-1 text-[13px] lg:flex"
      >
        <span className="mb-1 text-[12px] text-ink-3">On this page</span>
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="py-0.5">
            {section.label}
          </a>
        ))}
      </nav>
      <article className="flex min-w-0 flex-1 flex-col gap-7">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[26px] font-medium">Methods</h1>
          <P>
            Every number Poros reports has one written definition. This page lists them, with the constants and sources behind them, so any result can be
            checked in another tool. It describes engine {ENGINE_VERSION}.
          </P>
        </div>

        <Section id="model" title="The model">
          <Formula>STOIIP = A · h · NTG · φ · (1 − Sw) / Boi</Formula>
          <Formula>mass in place = STOIIP · ρo, when an oil density is entered</Formula>
          <P>
            STOIIP is a stock-tank volume, so the density is the stock-tank oil density at standard conditions: the dead oil left once the gas has come out, not
            reservoir oil. Gross thickness is the full reservoir interval; net-to-gross then removes the non-reservoir part. Oil saturation is 1 − Sw.
          </P>
          <Table
            head={["Input", "Volve case", "Physical limits", "Units offered"]}
            rows={[
              ["Area, A", "Lognormal", "above 0", "m², km², ha, acres, ft², mi²"],
              ["Gross thickness, h", "PERT", "above 0", "m, ft"],
              ["Net-to-gross, NTG", "PERT", "0 to 1", "fraction, %"],
              ["Porosity, φ", "PERT", "0 to 1", "fraction, %"],
              ["Water saturation, Sw", "PERT", "0 to 1", "fraction, %"],
              ["Formation volume factor, Boi", "PERT", "1.0 or above", "rm³/Sm³, rb/STB"],
              ["Oil density, ρo (optional)", "Not entered", "above 0", "kg/m³, t/m³, SG"],
            ]}
          />
        </Section>

        <Section id="volve" title="The Volve case">
          <P>
            Poros opens on Volve, an oil field in the Norwegian North Sea that Equinor produced from 2008 to 2016 and then released as open data. The oil lies
            in the Hugin Formation, a Middle Jurassic sandstone about 2,750 to 3,120 m below sea level.
          </P>
          <P>
            Area is measured on Equinor&apos;s map of the field, and thickness comes from Statoil&apos;s 1993 report on the discovery well. The other four
            inputs come from the operator&apos;s own simulation model, read from the printed output of its last run in September 2016. Each of those ranges runs
            from the lowest to the highest value across the model&apos;s regions, to two decimal places, and the most likely value is the field average.
            Net-to-gross is widened to take in a published figure of 0.9. Water saturation isn&apos;t widened to the 0.11 measured in the discovery well,
            because that well sits high on the structure, where the rock holds least water. Every value comes from its source; none was adjusted to bring the
            result closer to the Directorate&apos;s figure.
          </P>
          <Table head={["Input", "Entered", "Basis"]} rows={volveRows().map((row) => [row.input, row.entered, row.basis])} />
          <P>
            At {formatCount(VOLVE_CASE.simulation.runs)} Latin Hypercube runs the case gives P90 <M>{VOLVE_RESULT.p90}</M>, P50 <M>{VOLVE_RESULT.p50}</M> and
            P10 <M>{VOLVE_RESULT.p10}</M> million Sm³. The Norwegian Offshore Directorate lists <M>{VOLVE_REFERENCES.directorate.toFixed(2)}</M> million Sm³ of
            oil in place, inside that range: <M>{VOLVE_RESULT.directorateExceedance}%</M> of runs exceed it. The operator&apos;s 2016 model holds{" "}
            <M>{VOLVE_REFERENCES.operatorModel.toFixed(2)}</M>, above P10. That model was tuned to production history, with pore volume multiplied in boxes
            around several wells, and most of its oil-water contacts sit at 3,200 m against the 3,120 m of the development plan.
          </P>
          <P>
            Statoil&apos;s own estimate in 1993, made from the discovery well before any appraisal, was <M>7.22</M> to <M>12.83</M> million Sm³, with a mean of{" "}
            <M>10.33</M>. It assumed oil only down to 2,945 m, where the structure was then thought to spill. The{" "}
            <a href="/benchmarks#published" className="underline decoration-line-5 underline-offset-4">
              Benchmarks page
            </a>{" "}
            reruns that estimate from the report&apos;s own inputs.
          </P>
          <ul className="m-0 flex max-w-[860px] flex-col gap-2 pl-5 text-ink-2" data-volve-sources>
            {Object.entries(VOLVE_SOURCES).map(([id, source]) => (
              <li key={id}>
                {source.href ? (
                  <a className="underline decoration-line-5 underline-offset-4" href={source.href}>
                    {source.label}
                  </a>
                ) : (
                  source.label
                )}
              </li>
            ))}
          </ul>
          <P>Volve data: Equinor and the Volve licence partners, released under the Equinor Open Data Licence.</P>
        </Section>

        <Section id="distributions" title="Distributions">
          <P>
            Each input takes one of seven distributions. Percentile entry fits a two-parameter distribution from P90 and P10; an entered P50 is a consistency
            check, with a warning when it sits more than 5% from the fitted median.
          </P>
          <Items
            items={[
              [
                "Lognormal",
                <>
                  From P90 and P10: <M>μ = (ln P90 + ln P10) / 2</M> and <M>σ = (ln P10 − ln P90) / (2z)</M>, where <M>z = 1.2815515655446004</M>, the 90th
                  percentile of the standard normal. From mean m and standard deviation s: <M>σ² = ln(1 + (s/m)²)</M> and <M>μ = ln m − σ²/2</M>.
                </>,
              ],
              [
                "Normal",
                <>
                  From P90 and P10: <M>μ = (P90 + P10) / 2</M> and <M>σ = (P10 − P90) / (2z)</M>. From mean and standard deviation directly.
                </>,
              ],
              [
                "Beta",
                <>
                  On the input&apos;s range, 0 to 1 for fractions. The two shape parameters are solved by damped Newton iteration in their logarithms until the
                  fitted P90 and P10 reproduce the entries; a fit that cannot is refused with a message. From mean and standard deviation, by the method of
                  moments on the range.
                </>,
              ],
              ["Triangular", "Minimum, most likely and maximum, with closed-form quantiles."],
              [
                "PERT",
                <>
                  A beta on minimum to maximum with <M>α = 1 + 4(mode − min) / (max − min)</M> and <M>β = 1 + 4(max − mode) / (max − min)</M>.
                </>,
              ],
              ["Uniform", "Minimum and maximum."],
              ["Fixed", "One value, used in every run."],
            ]}
          />
          <P>
            Quantiles are closed form for the normal, lognormal, triangular and uniform. The normal quantile is Wichura&apos;s AS241, the algorithm R uses,
            accurate to about 1e−16 across its range. Beta and PERT use an 8,193-point table over normal scores −6 to +6, interpolated on a log scale and
            accurate to 1e−6 or better, with exact computation beyond that range.
          </P>
        </Section>

        <Section id="limits" title="Physical limits">
          <P>{TERMS.limits.text}</P>
          <P>
            Each uniform draw u maps to <M>F(a) + u · (F(b) − F(a))</M> before the quantile, where a and b are the limits, so every sample falls inside them
            with the right shape. Nothing is clamped. The input cards show the effective P90, P50 and P10 after limits, and a warning appears when more than 1%
            of a fitted distribution lies outside them.
          </P>
        </Section>

        <Section id="units" title="Units and constants">
          <P>
            Every constant derives from four exact definitions: <M>1 ft = 0.3048 m</M>; <M>1 acre = 43,560 ft²</M>; <M>1 US gallon = 3.785411784 L</M>;{" "}
            <M>1 bbl = 42 US gallons</M>.
          </P>
          <Table
            head={["Quantity", "Value used", "Textbook rounding"]}
            rows={[
              ["Barrels per cubic metre", <M key="a">6.289811</M>, "6.29, 0.003% off"],
              ["Barrels per acre-foot", <M key="b">7,758.367</M>, "7,758, 0.005% off"],
              ["Acres per square kilometre", <M key="c">247.105</M>, ""],
              ["Water at 60 °F, for specific gravity", <M key="d">999.016 kg/m³</M>, ""],
              ["API gravity", <M key="e">141.5 / SG − 131.5</M>, ""],
            ]}
          />
          <P>
            Boi is rb/STB in field units and rm³/Sm³ in SI: the same number, labelled per system. Fractions are stored as fractions and shown as fractions or
            percent. Field units use M for thousand and MM for million; SI uses M for mega, so every unit carries its full name on hover and none appears as a
            bare M. Canadian volumes are written 10³ m³ and 10⁶ m³, as published.
          </P>
          <Table head={["Preset", "Area", "Thickness", "Boi", "Density", "Results", "Standard conditions"]} rows={presetRows()} />
          <P>
            Numbers on screen pass through one formatter: one decimal place from 10 upwards, three significant figures below 10, and whole numbers from a
            million. Percentages show one decimal place, or two significant figures below 1%. So 196.94 reads 196.9, 19.95 reads 20.0 and 0.229 reads 0.229.
          </P>
        </Section>

        <Section id="sampling" title="Sampling">
          <Items
            items={[
              ["Monte Carlo", "Every draw is independent and uniform."],
              ["Latin Hypercube", <>{TERMS.lhs.text} It draws once inside each of n equal-probability slices, in an independent random order per input.</>],
              [
                "Random numbers",
                "xoshiro128** seeded through splitmix32. Two 32-bit outputs combine into one 53-bit uniform strictly inside 0 to 1, so no quantile is ever asked for at exactly 0 or 1.",
              ],
              [
                "Seed",
                <>
                  {TERMS.seed.text} Each input draws from its own stream, derived from the seed and the input&apos;s name, so adding or removing an input never
                  changes the others&apos; samples.
                </>,
              ],
              [
                "Number of runs",
                <>
                  {TERMS.runs.text} Runs go from 1,000 to 1,000,000. Up to 100,000 runs the workspace re-runs 300 ms after each edit; above that, Run updates
                  it.
                </>,
              ],
            ]}
          />
        </Section>

        <Section id="correlation" title="Correlation">
          <P>{TERMS.correlation.text}</P>
          <P>
            Correlations are Spearman rank targets, met by Iman-Conover reordering on its own random stream. Rank targets convert to normal-score targets by{" "}
            <M>ρ = 2 sin(π ρₛ / 6)</M>, the exact relation for normal variables, and van der Waerden scores carry them. Reordering keeps each input&apos;s exact
            values, so its distribution and its Latin Hypercube slices survive. Targets that cannot hold together are refused, naming the pair to change, and
            the rank correlations actually reached are shown after each run.
          </P>
        </Section>

        <Section id="statistics" title="Statistics">
          <Items
            items={[
              ["Percentiles", "Linear interpolation between sorted results, Hyndman and Fan's type 7, the default in NumPy and in Excel's PERCENTILE.INC."],
              ["P90, P50 and P10", <>{TERMS.percentiles.text} P90 is the 10th percentile of results and P10 the 90th.</>],
              [
                "Intervals",
                <>
                  Each percentile carries a 99.9% order-statistic interval: the sorted results at ranks <M>n·p ± 3.29·√(n·p·(1 − p))</M>. The mean carries{" "}
                  <M>mean ± 3.29 · sd / √n</M>. Under Latin Hypercube the true error is smaller, so these are conservative.
                </>,
              ],
              [
                "Settled",
                "A run is settled when the P90, P50 and P10 intervals all sit within ±1% of their values. When one does not, the warning suggests n · (widest / 1%)² runs, rounded up and capped at 1,000,000.",
              ],
              ["Mean and spread", "Mean and standard deviation (n − 1) of the results, summed with compensation so long runs lose no precision."],
              ["P10/P90 ratio", TERMS.ratio.text],
              [
                "Swanson's mean",
                <>
                  <M>0.3 · P90 + 0.4 · P50 + 0.3 · P10</M>. {TERMS.swanson.text}
                </>,
              ],
              ["Inputs at P50", "The result with every input at its own P50. It usually differs from the simulated P50, which is why both are shown."],
              ["Exceedance curve", <>{TERMS.exceedance.text} It is drawn from 1,001 evenly spaced percentiles.</>],
              ["Histogram", "Bins by the Freedman-Diaconis rule over the full range, capped at 60, drawn on the exceedance curve's axis."],
              [
                "Log-probability",
                "Results at 15 chances from 99% to 1% against a lognormal fitted to the logarithms of the positive results. A straight run means lognormal; a bend shows where the results depart.",
              ],
              ["Convergence", <>{TERMS.convergence.text} Percentiles are recomputed at 20 checkpoints spaced evenly on a log scale from 1,000 runs.</>],
            ]}
          />
        </Section>

        <Section id="sensitivity" title="Sensitivity">
          <Items
            items={[
              [
                "Swing tornado",
                <>{TERMS.tornado.text} Every other input stays at its P50; bars start from the inputs-at-P50 result and are sorted by width.</>,
              ],
              ["Rank correlation", "Spearman correlation between each input and STOIIP across all runs."],
              [
                "Contribution to variance",
                <>
                  {TERMS.contribution.text} Squared rank correlations, scaled to total 100% and signed by direction. With correlated inputs the shares overlap,
                  and the chart says so.
                </>,
              ],
              ["Spider plot", "STOIIP with one input stepped from its 10th to its 90th percentile in nine steps, the others at P50."],
            ]}
          />
        </Section>

        <Section id="validation" title="Validation">
          <P>
            Eight conditions stop a run and five only warn. Every message names the input, the value entered and what would fix it, and the same messages appear
            beside the field.
          </P>
          <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))" }}>
            <Table
              caption="Blocking"
              head={["Rule", "Stops the run when"]}
              rows={[
                ["Missing value", "a field needed by the distribution is empty"],
                ["Order", "P90 is not below P10, or P50, most likely or the minimum is out of order"],
                ["Physical limit", "a value lies outside its physical limits, or a standard deviation is not above 0"],
                ["Bounds", "bounds loosen the physical limits or leave no part of the distribution"],
                ["Fit", "the distribution cannot be fitted to the entries"],
                ["Correlation", "a target is outside −1 to 1, repeated, on a fixed or missing input, or the set cannot hold together"],
                ["Mass without density", "results are asked for in tonnes with no oil density"],
                ["Simulation", "runs are not a whole number from 1,000 to 1,000,000, or the seed is not a whole number from 0 to 4,294,967,295"],
              ]}
            />
            <Table
              caption="Warnings"
              head={["Rule", "Warns when"]}
              rows={[
                ["Truncation", "more than 1% of a fitted distribution lies outside its limits"],
                ["P50 mismatch", "an entered P50 sits more than 5% from the fitted median"],
                ["Not settled", "any percentile interval is wider than ±1%"],
                ["Porosity and Sw", "porosity and water saturation are correlated positively"],
                ["Density range", "more than 1% of the density lies outside 0.70 to 1.05 t/m³"],
              ]}
            />
          </div>
        </Section>

        <Section id="reproducibility" title="Reproducibility">
          <P>
            A case link holds the whole case, compressed into the address. Opened anywhere, it gives bit-identical results in the same browser engine, because
            the seed fixes every random stream and every result carries the engine version that produced it. Runs happen in a Web Worker inside the browser;
            nothing is sent to a server.
          </P>
          <P>
            The engine is checked by eleven tests, from exact answers to published studies, and against a separate Python implementation, with NumPy and SciPy,
            that shares no code with it. The Benchmarks page reruns nine of them live in the browser.
          </P>
        </Section>

        <Section id="terms" title="Terms">
          <P>The one-line explanations used across the workspace, each with the section that gives its long form.</P>
          <dl className="m-0 grid max-w-[860px] gap-x-6 gap-y-3" style={{ gridTemplateColumns: "minmax(0, 220px) minmax(0, 1fr)" }}>
            {TERM_IDS.map((id) => (
              <div key={id} className="contents" data-term={id}>
                <dt className="text-ink-1">
                  <a href={`#${TERM_SECTION[id]}`} className="text-ink-1 underline decoration-line-5 underline-offset-4">
                    {TERMS[id].concept}
                  </a>
                </dt>
                <dd className="m-0 text-ink-2">{TERMS[id].text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="sources" title="Sources">
          <ul className="m-0 flex max-w-[860px] flex-col gap-2 pl-5 text-ink-2">
            <li>
              <a
                className="underline decoration-line-5 underline-offset-4"
                href="https://jpt.spe.org/recently-released-guidelines-supplement-petroleum-resources-management-system"
              >
                SPE, Guidelines for Application of the Petroleum Resources Management System
              </a>
            </li>
            <li>
              <a className="underline decoration-line-5 underline-offset-4" href="https://petrowiki.spe.org/Resources_and_reserves_models">
                PetroWiki, Resources and reserves models
              </a>
            </li>
            <li>
              <a className="underline decoration-line-5 underline-offset-4" href="https://www.sodir.no/en/about-us/use-of-content/conversion-table">
                Norwegian Offshore Directorate, conversion table
              </a>
            </li>
            <li>
              <a
                className="underline decoration-line-5 underline-offset-4"
                href="https://www.nstauthority.co.uk/news-publications/reserves-and-resources-report-as-at-end-2023"
              >
                North Sea Transition Authority, reserves and resources report
              </a>
            </li>
            <li>
              Iman, R. L. and Conover, W. J. (1982). A distribution-free approach to inducing rank correlation among input variables. Communications in
              Statistics: Simulation and Computation 11(3).
            </li>
            <li>
              McKay, M. D., Beckman, R. J. and Conover, W. J. (1979). A comparison of three methods for selecting values of input variables in the analysis of
              output from a computer code. Technometrics 21(2).
            </li>
            <li>Hyndman, R. J. and Fan, Y. (1996). Sample quantiles in statistical packages. The American Statistician 50(4).</li>
            <li>Wichura, M. J. (1988). Algorithm AS 241: the percentage points of the normal distribution. Applied Statistics 37(3).</li>
            <li>Blackman, D. and Vigna, S. (2021). Scrambled linear pseudorandom number generators. ACM Transactions on Mathematical Software 47(4).</li>
            <li>
              Freedman, D. and Diaconis, P. (1981). On the histogram as a density estimator: L2 theory. Zeitschrift für Wahrscheinlichkeitstheorie und verwandte
              Gebiete 57(4).
            </li>
            <li>Hurst, A., Brown, G. C. and Swanson, R. I. (2000). Swanson&apos;s 30-40-30 rule. AAPG Bulletin 84(12).</li>
            <li>The benchmark studies and their links are listed with each test on the Benchmarks page.</li>
          </ul>
        </Section>
      </article>
    </div>
  );
}
