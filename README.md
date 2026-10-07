# Poros

Probabilistic volumetrics for oil in place. Poros runs a Monte Carlo or Latin Hypercube simulation of stock-tank oil initially in place (STOIIP) in the browser, reports P90, P50 and P10 with their confidence intervals, and proves itself against exact answers, an independent NumPy reference and published studies.

```
STOIIP = A · h · NTG · φ · (1 − Sw) / Boi
```

The workspace opens on Volve, the North Sea field Equinor released as open data. Its area is measured on Equinor's map of the field, its thickness comes from Statoil's 1993 discovery report, and its other inputs come from the operator's 2016 simulation model; the Methods page gives the source of each. The Norwegian Offshore Directorate's 18.70 million Sm³ of oil in place falls inside its P90 to P10.

Build steps 1 to 4 deliver the engine and the web app: the workspace that edits a case, runs it in a Web Worker and draws every result; the Compare, Benchmarks and Methods pages; chart and report exports; and the accessibility, units and reproducibility checks.

## Repository

| Path | Holds |
| --- | --- |
| `packages/engine` | The TypeScript engine: case schema, units, sampling, correlation, statistics, sensitivity, validation, the run entry point, its Web Worker wrapper and the benchmark fixtures |
| `apps/web` | The Next.js app: the workspace with its nine charts, share links and exports, and the Compare, Benchmarks and Methods pages |
| `reference` | An independent NumPy and SciPy implementation used only as a test tool |
| `.github/workflows/ci.yml` | Engine type checks, tests with a 95% line coverage gate and timing tests; the reference check; web type checks, unit tests with a 90% gate, the production build and the browser tests |

## Requirements

- Node.js 20.9 or later (22 recommended) and npm 10 or later
- Python 3.11 or later with NumPy and SciPy, for the reference only
- Playwright's Chromium for the browser tests: `npx playwright install chromium` once, or point `CHROMIUM_PATH` at an existing Chromium

## Commands

| Command | Does |
| --- | --- |
| `npm ci` | Installs exactly the versions in the lockfile |
| `npm run dev` | Starts the workspace at http://localhost:3000 |
| `npm run build` | Builds the workspace for production |
| `npm run typecheck` | Type checks the engine, the web app and all their tests |
| `npm test` | Runs every engine and web unit test |
| `npm run coverage` | Runs the tests and fails below 95% line coverage for the engine or 90% for the web logic |
| `npm run e2e` | Runs the browser tests in Chromium against the production build (run `npm run build` first) |
| `ALL_BROWSERS=1 npm run e2e` | Adds the reproducibility checks in Firefox and WebKit (run `npx playwright install firefox webkit` once) |
| `npm run timing` | Times the full engine on the EG556N case, alone and uninstrumented |
| `npm run benchmarks` | Runs the eleven benchmark tests with a verdict per check |
| `python reference/fixtures.py` | Runs every fixture through the NumPy reference and checks its recorded values and verdicts |

## Engine modules

| Module | Owns | Proven by |
| --- | --- | --- |
| `units` | Exact constants, conversion to SI, presets, volume and mass units, display formatting | Round trips to 1e-12; 1 acre-ft = 7,758.367 bbl; the same case in field and SI units gives the same results |
| `schema` | Parsing, version checks and share-link encoding | Every example case survives a link round trip unchanged; invalid cases are rejected with the field named |
| `distributions` | Fitting from each entry mode; quantile, cdf, density, mean and sd; truncation at limits | Fitted P90 and P10 reproduce the entries to 1e-9; moments match closed forms; table quantiles match exact ones to 1e-6 relative |
| `rng` | xoshiro128** seeded through splitmix32, one stream per input | The reference implementation's published output; pinned first draws |
| `sampling` | Monte Carlo and Latin Hypercube uniforms | Exactly one sample in each of n equal-probability slices |
| `correlation` | Matrix checks and Iman–Conover reordering | Invalid matrices named by pair; rank targets met within 0.01 at 100,000 runs; values unchanged as a set |
| `model` | The STOIIP formula over typed arrays, times density for a mass unit | The hand calculation; an uncorrelated density leaves volumes bit-identical |
| `statistics` | Percentiles, mean, sd, intervals, settling, exceedance, histogram, log-probability, convergence, ranks | Matches NumPy on fixed arrays to 1e-12 |
| `sensitivity` | Swing tornado, rank correlations, variance contributions, spider series | (6/π)·asin(ρ/2) within 0.005 for an independent lognormal product |
| `validate` | Eight blocking rules and five warnings | One test per rule, each asserting the exact message |
| `run` | Runs a case and stamps the result with the engine version; on request returns every sampled input for export | Bit-identical repeats; worker messages carry the transferable buffers; exported columns rebuild STOIIP to 1e-12 |
| `benchmark` | Eleven fixtures, tolerance bands and verdicts | All eleven fixtures return their expected verdicts |

## Web app

Six pages share one header, footer and theme switch:

| Route | Page |
| --- | --- |
| `/` | The front page: what Poros does, the Volve result with the Directorate's figure marked on its curve, the evidence and the way into the workspace. Old case links to `/` move on to the workspace |
| `/workspace` | The workspace: inputs in formula order on the left, results and four chart tabs on the right, and a drawer for the inputs below 1,024 px. On desktop the case bar stays in view and the inputs scroll on their own |
| `/compare` | The current case and up to three saved ones, run in the worker, with overlaid exceedance curves and a side-by-side table that names what differs |
| `/benchmarks` | Nine of the eleven tests rerun live in the browser under three questions: does Poros reproduce real estimates, does an independent check agree, and is the maths exact. Each shows its checks, the reason for any disagreement and, on request, a comparison chart. The two tests about the original app and the course case stay in the code only |
| `/methods` | Every formula, constant, percentile definition and source, the inputs and sources of the Volve case, and the long form of each one-liner |
| `/report` | A printable report of the case in the link: results, inputs, warnings and six charts, laid out for A4 |

In the workspace:

| Part | Behaviour |
| --- | --- |
| Engine worker | Every run happens in a Web Worker loaded from `@poros/engine/worker`, so the page never blocks. A newer edit replaces any queued run; results arrive as transferred typed arrays. |
| Live runs | Up to 100,000 runs the case re-runs 300 ms after the last edit. Above that, Run updates it. The opening case runs on arrival at any size. Older results stay on screen, dimmed, until new ones arrive. |
| Validation | The engine's validator runs on every edit. A blocking error marks the field, shows the exact message, disables Run and Share and labels the results as belonging to the last valid case. |
| Units | Switching the preset or an input's unit converts the entered values exactly, so the physical result does not change. |
| Distributions | Switching distribution seeds the new one from the current effective P90, P50 and P10, held inside physical limits. |
| Share, save and export | Share copies a link holding the whole case in the address hash. Save keeps the case for Compare, in this browser. Export saves the case file or every run as CSV, with every input and the result at full precision and the standard conditions in the header. |
| Learning layer | All thirteen one-liners from the decision log appear beside their terms. |
| Themes | Dark by default; light for print and on request, remembered per browser. |

Charts are SVG drawn from the result arrays with d3 scales, except the input-against-STOIIP scatter, which is drawn on canvas from the 5,000-run display sample. Every chart has hover read-outs and a data table, and exports as a self-contained SVG with IBM Plex embedded, a PNG at twice screen resolution, or its data as CSV with the case, the standard conditions and the case link as comment lines.

## Quality checks

| Check | How |
| --- | --- |
| Accessibility | An axe audit against WCAG 2.1 A and AA on every page and result tab, in both themes and in the phone drawer, must find zero violations. Axe cannot judge contrast for text inside SVG charts; those colours are fixed tokens checked by hand: 5.9:1 for secondary text on black and 5.4:1 on paper. |
| Units | In all five presets, the scan counts 7 numbers in the results, 18 entry fields and 12 tornado input values, and checks the unit beside every one, the unit chip, the axis title and the stated standard conditions. |
| Reproducibility | The Volve case must reproduce the engine's recorded results bit for bit in Node and to 1e-9 in the browser, and a share link must reproduce identical results in a fresh browser context. CI runs these in Chromium, Firefox and WebKit. |

## Measured performance

The EG556N case on Node 22, measured with `npm run timing`:

| Runs | First run in a fresh process | Later runs |
| --- | --- | --- |
| 100,000 | about 0.65 s | about 0.2 s |
| 1,000,000 | | about 1.5 s |

The first run includes compiling the code and building one quantile table per beta input; tables are cached per shape, so edits to other inputs reuse them.

## Benchmarks

| Fixture | Checks | Verdict |
| --- | --- | --- |
| T1-FIXED | Every input fixed at the original means: 208.368 MMSTB | PASS |
| T1-LOGN | Lognormal product with exact P90, P50, P10 and mean | PASS |
| T1-UNIF | Stanko's all-uniform example, exact mean 311.935 MMSTB | PASS |
| T1-CORR | EG556N case rank correlations within 0.01 | PASS |
| T2-ORIG | Original app inputs, limits applied, within 3% | PASS |
| T2-EG556N | EG556N case against the NumPy reference, within 1% | PASS |
| T2-VOLVE | Volve case against the NumPy reference, within 1% | PASS |
| T4-SIEMEK | Siemek and Nagy (2004), condensate, triangular FVF | PASS on P90 and P50; P10 disagrees with publication |
| T4-THANDER | Thander, Sircar and Karmakar (2014) | PASS on the mean; P90 and P10 disagree with publication |
| T4-KOSOVA | Kosova et al. (2015), oil in place in tonnes | PASS within 5%; the density warning fires as expected |
| T4-STATOIL93 | Statoil (1993), Theta Vest (now Volve) discovery report, table 10.1 | PASS on the mean (1%) and P90 (3%); P10 disagrees with publication, because the report does not define its distribution type |

T2-ORIG and T2-EG556N run in the code only. The Benchmarks page shows the other nine.

A value is marked as disagreeing with its publication only when the engine and the NumPy reference agree with each other, both fall outside the published band, and the evidence is recorded with the fixture.

## Methods in brief

- Percentile entry fits two-parameter distributions from P90 and P10; an entered P50 is a consistency check.
- Values are drawn inside physical limits by mapping each uniform to F(a) + u · (F(b) − F(a)) before the quantile. Nothing is clamped.
- Beta and PERT quantiles use an 8,193-point table in normal-score space, interpolated on a log scale, with exact computation beyond ±6.
- The normal quantile is Wichura's AS241, the algorithm R uses, accurate to about 1e-16 across the whole range.
- Correlations are Spearman rank targets, met by Iman–Conover reordering on its own random stream.
- Percentiles use Hyndman–Fan type 7; each carries a 99.9% order-statistic interval, and a run is settled when every interval is within ±1%.
- Every number on screen passes through one formatter: one decimal place from 10 upwards, three significant figures below 10, whole numbers from a million, and percentages to one decimal place.
