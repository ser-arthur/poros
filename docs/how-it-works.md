# How it works

This document explains Poros step by step, in the same order as the README: the data, the terms, how each input becomes a set of samples, how the samples become a result, how to read the result, and how the engine is kept correct. [benchmarks.md](benchmarks.md) has the tests against known answers. The app's [Methods page](https://poros.sintim.studio/methods) gives the same definitions beside the tool.

## 1. The data

Poros opens on Volve, an oil field in the Norwegian North Sea operated by Statoil, now Equinor. The oil lies in the Hugin Formation, a Middle Jurassic sandstone about 2,750 to 3,120 m below sea level.

The area is measured on Equinor's map of the field, and the thickness comes from Statoil's 1993 report on the discovery well. The other four inputs come from the operator's own simulation model, read from the printed output of its last run in September 2016. Each of those four runs from the lowest to the highest value across the model's regions, to two decimal places, and the most likely value is the field average.

| Input | Entered as | Values | Basis |
|---|---|---|---|
| Area | Lognormal | P90 4.50, P50 5.20, P10 6.00 km² | Measured on Equinor's map of the field, inside the 3,120 m oil-water contact of the development plan: 4.5 to 6.0 km², depending on where the southern edge of the trap is drawn. Sánchez González (2022) and Dongmo et al. (2022) give about 6 km². |
| Gross thickness | PERT | 18.0, 27.0, 36.0 m | Statoil's 1993 discovery report: 18 m drilled in well 15/9-19 SR, thinned by faults; 24.7 to 27.0 m once the faulting is restored; 35.5 m, the thickest Hugin in nearby wells. Statoil used 18, 27 and 36 m. As a check, the operator's model holds 135.7 million m³ of rock above its contacts, which over 5.2 km² is 26 m. |
| Net-to-gross | PERT | 0.900, 0.930, 0.960 | Share of model cells at or above the operator's 10% porosity cut-off: 0.926 for the field, 0.916 to 0.956 by region. The 1993 discovery well gave 0.924, and Pelemo-Daniels and Stewart (2024) give 0.9. |
| Porosity | PERT | 0.200, 0.220, 0.250 | Model cells at or above the cut-off average 0.223, from 0.197 to 0.247 by region. The 1993 discovery well gave 0.226, and published averages run from 0.21 to 0.23. |
| Water saturation | PERT | 0.160, 0.180, 0.200 | Connate water in the model's net cells averages 0.177, from 0.164 to 0.201 by region. The 1993 discovery well, high on the structure, gave 0.11, and Statoil then used 0.05 to 0.20. |
| Formation volume factor, Boi | PERT | 1.38, 1.45, 1.50 | The model's PVT tables at its initial 337 bar give 1.376 for the 15/9-19 A oil and 1.498 for the main-field oil. The field averages 1.45 two ways: from the tables and from pore volume over stock-tank oil. Samples from the 1993 discovery well gave 1.50 and 1.505. |
| Porosity and water saturation | Rank correlation | −0.38 | Measured across the model's 63,370 cells at or above the porosity cut-off. |

Two published values needed a decision. Net-to-gross is widened to take in a published figure of 0.9. Water saturation isn't widened to the 0.11 measured in the discovery well, because that well sits high on the structure, where the rock holds least water, and the range describes the whole field. Taking 0.11 in as the minimum would raise the P50 from 16.3 to 16.5 million Sm³.

No input was adjusted to bring the result closer to the official figure. The Methods page lists every source with its link.

## 2. Terms used here

- **STOIIP:** stock-tank oil initially in place. The oil a reservoir held before any was produced, measured as the volume it would fill at the surface.
- **Sm³:** standard cubic metres, a volume at standard surface conditions. In the Norwegian units used for Volve these are 15 °C and 101.325 kPa.
- **MMSTB:** million stock-tank barrels, the same idea in field units. One cubic metre is 6.289811 barrels.
- **Run:** one draw of every input, multiplied into one volume. A simulation is many runs.
- **Distribution:** the shape given to a range, which says which values are more likely.
- **P90, P50 and P10:** the low, middle and high cases. P90 is the volume that 90% of runs reach or exceed, so it is the smallest of the three.
- **Exceedance curve:** the chance of finding at least each volume.
- **Rank correlation:** how closely two inputs rise and fall together, measured on the order of their values, from −1 to 1.
- **Seed:** the number that fixes the random draws. The same seed and inputs always give the same result.
- **Case:** everything needed to repeat a result: the inputs, their units, the correlations, the number of runs, the seed and the sampling method.

## 3. Describing an input

Each input takes one of seven distributions:

| Distribution | Entered as | Suits |
|---|---|---|
| Lognormal | P90 and P10, or mean and standard deviation | A quantity that can't fall below zero and has a long high side, such as area |
| Normal | P90 and P10, or mean and standard deviation | A quantity spread evenly about its average |
| Beta | P90 and P10, or mean and standard deviation | A fraction, between 0 and 1 |
| Triangular | Minimum, most likely and maximum | A quantity known only by its ends and its best value |
| PERT | Minimum, most likely and maximum | The same, with less weight near the ends |
| Uniform | Minimum and maximum | A quantity where no value is more likely than another |
| Fixed | One value | A quantity taken as known |

Where a P90 and P10 are entered, the distribution is fitted to pass through both, to within one part in a billion. An entered P50 is used as a check, and a warning appears when it sits more than 5% from the fitted middle value.

### Physical limits

Net-to-gross, porosity and water saturation stay between 0 and 1. The formation volume factor stays at 1 or above, since oil loses gas and shrinks on its way to the surface. Area, thickness and density stay above zero.

A distribution that reaches past a limit is cut there, and the samples are drawn from what remains. Each uniform draw `u` becomes `F(a) + u × (F(b) − F(a))`, where `F` is the share of the distribution below a value and `a` and `b` are the limits. No sample is moved to the limit, so there is no false pile-up of values there. A warning appears when more than 1% of a distribution lies outside its limits.

## 4. Drawing the samples

**Random numbers.** The generator is xoshiro128**, started from the seed through splitmix32. Each input has its own stream, made from the seed and the input's name, so adding or removing an input never changes the samples of the others.

**Latin Hypercube sampling** divides each input into as many equally likely slices as there are runs, and draws once from each slice in a random order. The whole range is covered evenly, so the result settles in fewer runs. **Monte Carlo sampling** draws every value independently. Both are offered, for 1,000 to 1,000,000 runs.

**Correlation.** Linked inputs are reordered by the Iman-Conover method until each pair reaches its rank correlation, to within 0.01 at 100,000 runs. Each input keeps exactly the values that were drawn for it. A set of correlations that can't all hold at once is refused, and the message names the pair to change.

## 5. From samples to a volume

Every run applies one formula:

```
STOIIP = A × h × NTG × φ × (1 − Sw) / Boi
```

`A` is area, `h` gross thickness, `NTG` net-to-gross, `φ` porosity, `Sw` water saturation and `Boi` the formation volume factor. When an oil density is entered, the volume can also be given as a mass.

Entries are converted to SI units before the formula and to the chosen output unit after it. The conversions come from exact definitions: a foot is 0.3048 m, an acre 43,560 ft², a US gallon 3.785411784 litres and a barrel 42 US gallons. There are five unit presets: UK, US, Middle East, Norway and Canada. The same case entered in field units and in SI units gives the same result.

## 6. Reading the result

**The three cases.** The results are sorted, and each percentile is interpolated between its neighbours by the method NumPy uses by default (Hyndman and Fan's type 7).

**Confidence intervals.** Each percentile carries a 99.9% interval taken from the sorted results themselves. It measures only the effect of the random draws. It says nothing about whether the input ranges are right. Under Latin Hypercube sampling the true error is smaller, so the interval is cautious.

**Settled.** A run is settled when the intervals of the P90, P50 and P10 all lie within ±1%. When one doesn't, Poros suggests how many runs would settle it. The convergence chart recomputes the percentiles at 20 points along the run, so the reader can see them level off.

**What drives the range.** Three views answer this:

- The tornado chart moves one input at a time from its own P90 to its own P10, with the others at their middle values.
- The contribution to variance uses every run. It squares the rank correlation between each input and the result, and scales the squares to total 100%. For Volve, gross thickness takes 52.5%, area 38.0% and porosity 6.3%. When inputs are correlated their shares overlap, and the chart says so.
- The spider plot steps one input through its range in nine steps.

**Checks on the shape.** Swanson's mean, a quick average of the three cases, should land close to the simulated mean. The log-probability chart shows how close the results come to a lognormal shape.

## 7. Refusals and warnings

Poros checks a case after every edit. Eight conditions stop a run:

| Rule | Stops the run when |
|---|---|
| Missing value | A field the distribution needs is empty |
| Order | The values are out of order, such as a P90 above the P10 |
| Physical limit | A value lies outside its physical limits |
| Bounds | Tighter bounds set by the user loosen a physical limit, or leave nothing to draw from |
| Fit | No distribution of the chosen kind passes through the values entered |
| Correlation | A correlation is out of range, repeated, or can't hold together with the others |
| Mass without density | The result is asked for in tonnes with no oil density |
| Simulation | The number of runs or the seed is out of range |

Five more conditions give a warning, and the run goes ahead:

| Rule | Warns when |
|---|---|
| Truncation | More than 1% of a distribution lies outside its limits |
| P50 mismatch | An entered P50 sits more than 5% from the fitted middle value |
| Not settled | An interval is wider than ±1% |
| Porosity and water saturation | The two are set to rise together, when they usually move in opposite directions |
| Density range | More than 1% of the oil density lies outside 0.70 to 1.05 t/m³ |

Each message names the input, the value entered and what would fix it.

## 8. The same answer every time

A case link holds the whole case, compressed into the address after the `#`. Browsers don't send that part of an address to a server, so a case stays between the people who share the link.

The seed fixes every random draw, so the same case gives the same numbers to the last digit in the same browser engine. Different engines can round the last digits of functions such as the logarithm differently. The Volve result is therefore checked in Chromium, Firefox and WebKit against recorded values, to one part in a billion. Every result carries the version of the engine that made it.

## 9. How the app uses the engine

Every simulation runs in a Web Worker, a separate thread in the browser, so the page stays responsive. Up to 100,000 runs, the result updates 300 milliseconds after the last edit. Above that, the Run button updates it. The last valid result stays on screen until a new one replaces it.

Changing a unit converts the values already entered, so the case stays the same. Changing a distribution fills in the new one from the old one's P90, P50 and P10.

Every chart has a table of its data and can be saved as an SVG, a PNG or a CSV file. A case can be saved as a file, and every run can be exported as a CSV with each input and the result at full precision.

The pages are tested in a real browser:

- **Accessibility.** Every page and result tab must pass an automated audit against WCAG 2.1 A and AA, in the dark and light themes. The audit can't judge the contrast of text inside the charts, so that is checked by eye.
- **Units.** In each of the five presets, a test counts the numbers on the workspace and checks the unit beside each one.
- **Phones.** No page scrolls sideways at phone width, and the box that shows a chart's value stays on the screen.

## 10. The code

| Part of `packages/engine` | What it does | What its tests hold |
|---|---|---|
| `schema` | Reads, checks and encodes cases | Every example case survives a link unchanged, and an invalid one is refused with the field named |
| `units` | Constants, conversions and number formatting | Every conversion returns to its start within 1e-12 |
| `distributions` | Fits, samples and cuts each distribution | Fitted P90 and P10 match the entries within 1e-9, and quantiles match the exact ones within 1e-6 |
| `rng` | Random numbers | The output matches the published reference for the generator |
| `sampling` | Monte Carlo and Latin Hypercube draws | Exactly one sample falls in each slice |
| `correlation` | Checks and applies correlations | Targets are met within 0.01, and each input's values are unchanged as a set |
| `model` | The formula | It equals the calculation by hand |
| `statistics` | Percentiles, intervals, curves and convergence | It matches NumPy on fixed arrays within 1e-12 |
| `sensitivity` | Tornado, contributions and spider plot | Rank correlations match an exact formula within 0.005 |
| `validate` | The refusals and warnings of section 7 | One test for each rule, with its exact message |
| `run` | Runs a case from start to finish | The recorded results are reproduced to the last digit |
| `benchmark` | The eleven benchmark tests | Every check gives its recorded verdict |

The engine has no dependency on the app. `apps/web` holds the pages, the charts and the exports. `reference` holds the Python implementation, which reads the same case files and is used only for testing. `.github/workflows/ci.yml` runs all of it on each push.
