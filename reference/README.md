# The Python implementation

The Poros model written a second time, with NumPy and SciPy. It has its own code throughout, SciPy's quantiles and NumPy's random numbers, so a mistake in the engine is unlikely to appear here as well. When the two agree, that is evidence the engine is right. It reads the same case files as the engine and is used only for testing.

| File | What it does |
|---|---|
| `poros_reference.py` | Runs a case: `python poros_reference.py case.json` prints P90, P50, P10, mean and sd |
| `fixtures.py` | Runs the eleven benchmark tests, checks the recorded values and the expected outcomes, and prints PASS or FAIL with the number of checks compared |
| `statistics_vectors.py` | Writes the fixed arrays and NumPy's answers that the engine's statistics tests compare against |

## Setup

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python fixtures.py
```

Run these from this folder. It needs Python 3.11 or later. [docs/benchmarks.md](../docs/benchmarks.md) describes each test.

`python fixtures.py --record` rewrites the recorded reference values. Use it only when a test's case changes, and review the difference before committing.
