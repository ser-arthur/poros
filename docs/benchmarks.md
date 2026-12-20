# The benchmark tests

Eleven tests compare Poros with answers known from elsewhere. Between them they make 31 checks: 27 pass, and four disagree with a published figure. This page lists every check. The README explains [why there are four groups](../README.md#checking-the-engine) and what each one covers.

Each test is a complete case, stored with its expected values in [`packages/engine/src/fixtures/benchmarks.json`](../packages/engine/src/fixtures/benchmarks.json). The Python implementation in [`reference`](../reference/README.md) reads the same file and runs the same cases.

## How a check is judged

A check passes when Poros lands within the margin allowed for it. The margin depends on what the expected value is:

| Expected value | Margin allowed | Why |
|---|---|---|
| Multiplication by hand | 1 part in a billion | Nothing is random, so only rounding is left |
| An exact formula | The sampling spread, which is the result's own 99.9% interval | The formula is exact, and the simulation is drawn at random |
| A correlation asked for | ±0.01 | Reordering reaches a target closely, and rarely exactly |
| The Python implementation | ±1.0% | Both are simulations with their own random draws |
| The earlier calculator | ±3.0% | It made only 5,000 runs, and had no physical limits |
| A published study | ±1.0% on a mean, and ±3.0% or ±5.0% on a percentile | Papers round their results, and some give few details of their simulation |

A check outside its margin fails, with one exception. It is recorded as disagreeing with its publication when three things are true: Poros and the Python implementation agree with each other, both fall outside the margin, and the reason is written down with the test. A test that compares nothing counts as a failure.

## 1. Exact answers

### T1-FIXED: every input fixed

With every input fixed there is no uncertainty, and the answer is plain multiplication. Values in MMSTB, 1,000 runs.

| Check | Exact | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P50 | 208.4 | 208.4 | 0.0% | 1 in a billion | Pass |
| Mean | 208.4 | 208.4 | 0.0% | 1 in a billion | Pass |

### T1-LOGN: every input lognormal

Lognormal quantities multiplied together give a lognormal result, so a formula gives its exact percentiles and mean. Area, thickness, net-to-gross and porosity vary, and the other two inputs are fixed. Values in MMSTB, 200,000 runs.

| Check | Exact | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 130.6 | 130.6 | +0.032% | sampling spread | Pass |
| P50 | 197.7 | 197.7 | 0.0% | sampling spread | Pass |
| P10 | 299.4 | 299.6 | +0.059% | sampling spread | Pass |
| Mean | 208.4 | 208.4 | 0.0% | sampling spread | Pass |

### T1-UNIF: every input uniform

A worked example from a teaching compendium by Stanko at NTNU, the Norwegian university. With independent inputs, the average of a product is the product of the averages, so the exact mean is known. The example gives a rock volume, entered here as an area with a thickness of 1 m. Values in MMSTB, 200,000 runs. Source: [Stanko compendium, NTNU](https://www.researchgate.net/publication/340412472).

| Check | Exact | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| Mean | 311.9 | 311.9 | 0.0% | sampling spread | Pass |

### T1-CORR: correlations come out as entered

Three pairs of inputs are asked to move together. Rank correlations, 100,000 runs.

| Pair | Target | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| Porosity with Sw | −0.500 | −0.500 | 0.000 | ±0.01 | Pass |
| NTG with porosity | 0.400 | 0.400 | 0.000 | ±0.01 | Pass |
| NTG with Sw | −0.300 | −0.301 | −0.001 | ±0.01 | Pass |

## 2. A separate implementation

### T2-VOLVE: the Volve case

The case Poros opens on. Values in million Sm³, 200,000 runs.

| Check | Python | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 12.9 | 12.9 | −0.20% | ±1.0% | Pass |
| P50 | 16.3 | 16.3 | +0.030% | ±1.0% | Pass |
| P10 | 20.4 | 20.4 | −0.0064% | ±1.0% | Pass |

### T2-COURSE: the course case

A case from the university course Poros began with. It has three linked pairs of inputs and beta distributions, which the Volve case doesn't use. Values in MMSTB, 200,000 runs.

| Check | Python | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 105.0 | 105.1 | +0.087% | ±1.0% | Pass |
| P50 | 196.9 | 197.0 | +0.011% | ±1.0% | Pass |
| P10 | 347.5 | 347.4 | −0.036% | ±1.0% | Pass |

## 3. Published studies

### T4-STATOIL93: Statoil's 1993 estimate for Volve

In 1993 the field was called Theta Vest, and one well had been drilled. Statoil's discovery report gives its inputs and its results. It assumed oil only down to 2,945 m. The report enters rock volume directly, and here the same volumes are entered as an area with a fixed thickness of 27 m. Values in million Sm³, 200,000 runs. Source: Statoil (1993), discovery evaluation report for well 15/9-19 SR, table 10.1, in [Equinor's Volve data set](https://www.equinor.com/energy/volve-data-sharing).

| Check | Published | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| Mean | 10.3 | 10.3 | −0.25% | ±1.0% | Pass |
| P90 | 7.22 | 7.08 | −1.9% | ±3.0% | Pass |
| P10 | 12.8 | 13.3 | +3.7% | ±3.0% | Disagrees |

**Why the P10 disagrees.** The report does not say which distribution its type B is. Triangular inputs match its mean to 0.3% and its P90 to 2%. PERT inputs put the mean 4.6% high, and no common shape matches all three published values.

### T4-KOSOVA: the Kuçova oil field, Albania

A heavy-oil field, with the result given in tonnes, so this test also covers the oil density. Values in Mt, 200,000 runs. Source: [Kosova et al. (2015)](https://biozoojournals.ro/oscsn/cont/31_2/03_Kosova.pdf).

| Check | Published | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 2.00 | 1.92 | −3.7% | ±5.0% | Pass |
| P50 | 3.73 | 3.81 | +2.2% | ±5.0% | Pass |
| P10 | 6.98 | 6.81 | −2.4% | ±5.0% | Pass |

The margin is ±5.0% because the published percentiles are read from a fitted lognormal. The paper describes heavy oil and enters its density as 0.50 to 0.95 t/m³, which reaches down to values far too light for heavy oil. Poros warns about this, and the test checks that it does.

### T4-SIEMEK: a gas-condensate field

The paper's unit for hydrocarbon volume is corrected from 10⁸ to 10⁹ m³. Without the correction, its own inputs don't give its own results. Values in million Sm³, 200,000 runs. Source: [Siemek and Nagy (2004)](https://actamont.tuke.sk/pdf/2004/n3/35siemek.pdf).

| Check | Published | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 8.33 | 8.30 | −0.38% | ±3.0% | Pass |
| P50 | 9.94 | 10.2 | +2.1% | ±3.0% | Pass |
| P10 | 17.7 | 13.1 | −26.0% | ±3.0% | Disagrees |

**Why the P10 disagrees.** The published P10 column is inconsistent with the paper's own ±10% triangular inputs, while its P90 and P50 columns agree with them.

### T4-THANDER: a worked oil-in-place example

Every input is triangular. The paper has no net-to-gross, so it is fixed at 1. Values in MMbbl, 200,000 runs. Source: [Thander, Sircar and Karmakar (2014)](https://www.ijltemas.in/DigitalLibrary/Vol.3Issue4/30-47.pdf).

| Check | Published | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| Mean | 74.4 | 74.7 | +0.41% | ±1.0% | Pass |
| P90 | 18.4 | 45.1 | +144.8% | ±3.0% | Disagrees |
| P10 | 150.5 | 107.0 | −28.9% | ±3.0% | Disagrees |

**Why the P90 and P10 disagree.** The paper reports a minimum of −90.96 MMbbl, which strictly positive inputs cannot produce, and a standard deviation of 55.24 MMbbl against 23.9 from both implementations.

## 4. The earlier calculator

### T2-ORIG: the earlier calculator's inputs

Poros was rebuilt from a simpler calculator that drew every input from a normal distribution, with no limits. Here the same inputs run inside the physical limits. Part of the formation volume factor's range falls below 1, so Poros warns that the distribution has been cut, and the test checks that it does. Values in MMSTB, 200,000 runs.

| Check | First version | Poros | Difference | Allowed | Result |
|---|---|---|---|---|---|
| P90 | 114.8 | 112.9 | −1.6% | ±3.0% | Pass |
| P50 | 196.6 | 196.9 | +0.16% | ±3.0% | Pass |
| P10 | 322.1 | 318.1 | −1.2% | ±3.0% | Pass |

## Running the tests

`npm run benchmarks` runs all eleven with the engine, and `python reference/fixtures.py` runs them with the Python implementation. Both run on every push. Nine also run in the browser on the [Benchmarks page](https://poros.sintim.studio/benchmarks). T2-COURSE and T2-ORIG are left off that page because they concern Poros's own past.
