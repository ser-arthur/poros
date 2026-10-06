# Poros

Probabilistic volumetrics for oil in place. Poros runs a Monte Carlo or Latin Hypercube simulation of stock-tank oil initially in place (STOIIP) in the browser, reports P90, P50 and P10 with their confidence intervals, and proves itself against exact answers, an independent NumPy reference and published studies.

```
STOIIP = A · h · NTG · φ · (1 − Sw) / Boi
```

This first build step delivers the engine and its tests. The web app follows in the next step and imports the engine as a package.

## Repository

| Path | Holds |
| --- | --- |
| `packages/engine` | The TypeScript engine: case schema, units, sampling, correlation, statistics, sensitivity, validation, the run entry point, its Web Worker wrapper and the benchmark fixtures |
| `reference` | An independent NumPy and SciPy implementation used only as a test tool |
| `.github/workflows/ci.yml` | Type checks, tests with a 95% line coverage gate, timing tests and the reference check |

## Requirements

- Node.js 20.9 or later (22 recommended) and npm 10 or later
- Python 3.11 or later with NumPy and SciPy, for the reference only

## Commands

| Command | Does |
| --- | --- |
| `npm ci` | Installs exactly the versions in the lockfile |
| `npm run typecheck` | Type checks the engine and its tests |
| `npm test` | Runs every engine test |
| `npm run coverage` | Runs the tests and fails below 95% line coverage |
| `npm run timing` | Times the full engine on the demo case, alone and uninstrumented |
| `npm run benchmarks` | Runs the ten benchmark fixtures with a verdict per check |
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
| `run` | Runs a case and stamps the result with the engine version | Bit-identical repeats; worker messages carry the transferable buffers |
| `benchmark` | Ten fixtures, tolerance bands and verdicts | All ten fixtures return their expected verdicts |

## Measured performance

The demo case on Node 22, measured with `npm run timing`:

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
| T1-CORR | Demo case rank correlations within 0.01 | PASS |
| T2-ORIG | Original app inputs, limits applied, within 3% | PASS |
| T2-DEMO | Demo case against the NumPy reference, within 1% | PASS |
| T4-SIEMEK | Siemek and Nagy (2004), condensate, triangular FVF | PASS on P90 and P50; P10 disagrees with publication |
| T4-SIEMEK-FIXED | The same case with a fixed FVF | PASS on P90 and P50; P10 disagrees with publication |
| T4-THANDER | Thander, Sircar and Karmakar (2014) | PASS on the mean; P90 and P10 disagree with publication |
| T4-KOSOVA | Kosova et al. (2015), oil in place in tonnes | PASS within 5%; the density warning fires as expected |

A value is marked as disagreeing with its publication only when the engine and the NumPy reference agree with each other, both fall outside the published band, and the evidence is recorded with the fixture.

## Methods in brief

- Percentile entry fits two-parameter distributions from P90 and P10; an entered P50 is a consistency check.
- Values are drawn inside physical limits by mapping each uniform to F(a) + u · (F(b) − F(a)) before the quantile. Nothing is clamped.
- Beta and PERT quantiles use an 8,193-point table in normal-score space, interpolated on a log scale, with exact computation beyond ±6.
- The normal quantile is Wichura's AS241, the algorithm R uses, accurate to about 1e-16 across the whole range.
- Correlations are Spearman rank targets, met by Iman–Conover reordering on its own random stream.
- Percentiles use Hyndman–Fan type 7; each carries a 99.9% order-statistic interval, and a run is settled when every interval is within ±1%.
- Every number on screen passes through one formatter set to three significant figures.
