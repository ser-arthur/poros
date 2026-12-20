# Poros

Poros estimates how much oil a reservoir holds. It is open source and runs in the browser, at [poros.sintim.studio](https://poros.sintim.studio).

Nobody can measure the oil in a reservoir directly. Engineers work it out by multiplying six quantities together, such as the area of the field, the thickness of the rock and the share of the rock that is pore space. What they know of each one comes from a few wells, a seismic map or a nearby field, so each is known only as a range. A single answer hides how uncertain the result is.

Poros takes each quantity as a range. It draws a value from every range, multiplies the values, and repeats this hundreds of thousands of times. Together the results show how likely each volume is, and Poros reports them as a low, middle and high case, known in the industry as P90, P50 and P10. This is the industry's standard probabilistic method, called Monte Carlo simulation.

![The Poros workspace on the Volve case, with the inputs on the left and the result and its curve on the right](docs/workspace.png)

## The data

Poros opens on a real field. Volve is an oil field in the Norwegian North Sea, operated by Statoil, now Equinor. It produced from 2008 to 2016, and in 2018 Equinor released its data to the public.

The calculation needs a range for each of the six quantities:

| Input | What it is | Range for Volve | Source |
|---|---|---|---|
| Area | The map area that holds oil | 4.5 to 6.0 km², middle value 5.2 | Measured on Equinor's map of the field |
| Gross thickness | The full thickness of the reservoir | 18 to 36 m, most likely 27 | Statoil's 1993 report on the discovery well |
| Net-to-gross | The share of that thickness that is reservoir rock | 0.90 to 0.96, most likely 0.93 | The operator's 2016 simulation model of the field |
| Porosity | The share of the rock that is pore space | 0.20 to 0.25, most likely 0.22 | The same model |
| Water saturation | The share of the pore space filled with water | 0.16 to 0.20, most likely 0.18 | The same model |
| Formation volume factor | How many volumes of oil in the reservoir shrink to one volume at the surface, as gas leaves it | 1.38 to 1.50, most likely 1.45 | The same model |

The area is entered as a P90, P50 and P10, so one value in ten falls below 4.5 km² and one in ten above 6.0. The other five are entered as a minimum, a most likely value and a maximum.

Two of the inputs move together. In the simulation model, rock with more pore space holds less water, so Poros draws porosity and water saturation with that link, a rank correlation of −0.38 measured across the model's cells.

Every value comes from its source. None was adjusted to bring the result closer to the official figure for the field. [docs/how-it-works.md](docs/how-it-works.md#1-the-data) has the reasoning for each range, with its sources.

Any other field can be entered the same way, in metric or field units.

## The two aims

The first aim is an estimate that shows its own uncertainty: how wide the range is, which inputs make it wide, and whether enough runs were made for the numbers to hold still.

The second aim is an estimate that anyone can check. Every formula and constant is written down, every result can be reproduced from a link, and the engine is tested against answers known from elsewhere.

## Estimating the oil in place

### The formula

The volume is called STOIIP, for stock-tank oil initially in place: the oil the reservoir held before any was produced, measured as the volume it would fill at the surface.

```
STOIIP = area × gross thickness × net-to-gross × porosity × (1 − water saturation) / formation volume factor
```

The first three give the volume of reservoir rock. Porosity gives the space inside it, water saturation takes away the part filled with water, and the formation volume factor turns oil in the reservoir into oil at the surface.

### Why the low cases can't just be multiplied

A quick way to a low case would be to multiply the low value of every input. For Volve that gives 10.6 million Sm³ (standard cubic metres, the volume at surface conditions). It would need all six inputs to come out low in the same field, which is unlikely: only 0.9% of Poros's runs fall below it. The same shortcut gives a high case of 24.6, and only 0.7% of runs exceed that. The shortcut makes the range look much wider than the inputs support, and simulation avoids it.

### From ranges to a result

1. **Describe each input.** Each range is given a shape that says which values are more likely. Seven are offered, such as lognormal, triangular and PERT.
2. **Keep it physical.** A fraction stays between 0 and 1, and the formation volume factor stays at 1 or above. The shape is cut at the limit and the rest is sampled, so no run ever holds an impossible value.
3. **Draw the samples.** The Volve case uses 200,000 runs. By default each range is divided into as many equally likely slices as there are runs, with one value drawn from each slice. This is Latin Hypercube sampling, and it settles in fewer runs than drawing every value at random, which is also offered.
4. **Link the inputs that move together.** The drawn values are reordered until each linked pair reaches its correlation. The values themselves don't change.
5. **Apply the formula** to every run.
6. **Sort the results** and read the three cases from them.

### The result for Volve

| Case | Meaning | Volve, million Sm³ |
|---|---|---|
| P90, the low case | A 90% chance that the true volume is at least this large | 12.9 |
| P50, the middle case | An even chance of more or less | 16.3 |
| P10, the high case | A 10% chance that the true volume is at least this large | 20.4 |

Gross thickness and area make most of the range: 52.5% and 38.0% of the variance in the results. Measuring either one better would narrow the estimate more than measuring the other four.

Each of the three values carries a 99.9% confidence interval, which shows how much it could move with a different set of random draws. Poros calls a run settled when all three intervals are within ±1%. The widest for Volve is ±0.24%.

### Against the official figure

The Norwegian Offshore Directorate lists 18.70 million Sm³ of oil originally in place in Volve. That falls between the P50 and the P10, and 22% of runs exceed it.

The operator's own 2016 simulation model holds 21.97 million Sm³, above the P10, and 4% of runs exceed it. That model had been adjusted to match years of production. Most of its contacts between oil and water lie at 3,200 m, deeper than the 3,120 m of the development plan, which is the depth used here to measure the area.

An estimate like this only spreads the uncertainty it is given. In 1993, with one well drilled, Statoil's high case for the field was 12.83 million Sm³, well below today's official figure. It assumed oil only down to 2,945 m, and later wells found it to about 3,120 m. No number of runs would have shown that, because the ranges didn't allow for it.

## Checking the engine

The result above is only as good as the engine that calculated it. Eleven tests check it, with 31 checks between them, in four groups. Each covers a gap in the one before.

**1. Exact answers.** Some cases can be solved by hand or with a formula. With every input fixed, the answer is plain multiplication. With every input lognormal, a formula gives the exact P90, P50 and P10. Poros matches all ten of these checks.

**2. A separate implementation.** Exact answers only exist for simple cases, and the Volve case isn't one of them. So the same method was written a second time in Python, with NumPy and SciPy, sharing no code with the engine. On the Volve case the two agree to within 0.21% on the P90, P50 and P10. They agree as closely on a second case, from the university course Poros began with.

**3. Published studies.** The two implementations could still share a misunderstanding of the method. So four published estimates are rerun from the inputs their authors give: Statoil's 1993 estimate for Volve, an oil field in Albania, a gas-condensate field and a worked example. Eight of the twelve checks pass. The other four disagree with the published figure, and the disagreement is kept and explained.

**4. The earlier calculator.** Poros was rebuilt from a simpler calculator. Its inputs are run again to show that the results moved only as far as the new physical limits and its smaller number of runs explain. All three checks pass.

| Test | What it checks | Result |
|---|---|---|
| T1-FIXED | Every input fixed, against multiplication by hand | 2 of 2 pass |
| T1-LOGN | Every input lognormal, against the exact formula | 4 of 4 pass |
| T1-UNIF | Every input uniform, against the exact mean | 1 of 1 passes |
| T1-CORR | Three linked pairs, against the correlations asked for | 3 of 3 pass |
| T2-VOLVE | The Volve case, against the Python implementation | 3 of 3 pass |
| T2-COURSE | The course case, against the Python implementation | 3 of 3 pass |
| T4-STATOIL93 | Statoil's 1993 estimate for Volve | 2 of 3 pass |
| T4-KOSOVA | The Kuçova oil field, Albania (2015) | 3 of 3 pass |
| T4-SIEMEK | A gas-condensate field (2004) | 2 of 3 pass |
| T4-THANDER | A worked oil-in-place example (2014) | 1 of 3 passes |
| T2-ORIG | The earlier calculator's inputs | 3 of 3 pass |

A check is recorded as disagreeing with its publication only when Poros and the Python implementation agree with each other, both fall outside the margin allowed for the published figure, and the reason is written down with the test. One paper, for example, reports a minimum below zero, which its own inputs can't produce. [docs/benchmarks.md](docs/benchmarks.md) has every check, with its figures and sources.

Nine of the eleven tests rerun in the browser each time the [Benchmarks page](https://poros.sintim.studio/benchmarks) opens.

### The same answer every time

A case link holds every input and the seed that fixes the random draws. Opened in the same kind of browser, it gives the same numbers to the last digit. In Chromium, Firefox and WebKit, the engines behind the main browsers, the Volve results match the recorded ones to within one part in a billion, and a test checks this on every change.

### What the tests don't show

- The tests show that the method is calculated correctly. They can't show that a set of input ranges is right for a field.
- Poros treats a reservoir as one body with one range for each input. A field made of separate blocks with different rock needs a case for each block.
- It estimates the oil in place. How much of it can be produced is a separate question.

## The pages

| Page | What it is for |
|---|---|
| [Workspace](https://poros.sintim.studio/workspace) | Edit a case and see its result, with charts for the distribution, the sensitivity, the inputs and the convergence |
| [Compare](https://poros.sintim.studio/compare) | Set the current case beside up to three saved ones |
| [Benchmarks](https://poros.sintim.studio/benchmarks) | Rerun the tests and read what each one shows |
| [Methods](https://poros.sintim.studio/methods) | Every formula, constant and source |
| [Report](https://poros.sintim.studio/report) | The open case as a printable A4 report |

Everything is calculated on the reader's own device, and no case is sent to a server.

## Run it

Poros needs Node.js 22.

```
npm ci
npm run dev
npm test
```

`npm run dev` opens the app at http://localhost:3000, and `npm test` runs the unit tests.

| Command | What it does |
|---|---|
| `npm run benchmarks` | Runs the eleven benchmark tests and prints each result |
| `npm run typecheck` | Checks the types in the engine, the app and their tests |
| `npm run coverage` | Runs the unit tests, and fails if they cover less than 95% of the engine's lines or 90% of the app's logic |
| `npm run timing` | Times the engine: 100,000 runs must finish within half a second, and a million within five |
| `npm run build` | Builds the app for production |
| `npm run e2e` | Runs the browser tests against that build. It needs `npx playwright install chromium` once |

The Python implementation needs Python 3.11 or later:

```
python -m venv .venv
source .venv/bin/activate
pip install -r reference/requirements.txt
python reference/fixtures.py
```

It runs all eleven tests again in Python and checks the values recorded with them.

The engine is a TypeScript package in `packages/engine`, the app is in `apps/web`, built with Next.js, and the Python implementation is in `reference`. [docs/how-it-works.md](docs/how-it-works.md#10-the-code) says what each part does. Each push to `main` runs every check above.

## Data and licence

The Volve ranges are based on data made available by Equinor and the Volve licence partners under the [Equinor Open Data Licence](https://www.equinor.com/content/dam/statoil/documents/what-we-do/Equinor-HRS-Terms-and-conditions-for-licence-to-data-Volve.pdf). None of Equinor's files are in this repository. The published studies are cited with their tests, and only their input and result figures are used.

The code is under the Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Two other projects use the Volve data: [volve-well-surveillance](https://github.com/ser-arthur/volve-well-surveillance), which finds faulty sensor readings in the wells' daily record, and [volve-field-data-analysis](https://github.com/ser-arthur/volve-field-data-analysis), a production dashboard.
