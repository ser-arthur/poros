# NumPy reference

An independent second implementation of the Poros model, written with NumPy and SciPy. It uses SciPy's exact quantiles, NumPy's random generator and different code throughout, so agreement with the engine is evidence, not repetition. It reads the same case JSON as the engine and is used only as a test tool.

| File | Does |
| --- | --- |
| `poros_reference.py` | Runs a case: `python poros_reference.py case.json` prints P90, P50, P10, mean and sd |
| `fixtures.py` | Runs every benchmark fixture, checks the recorded reference values and the expected verdicts, and prints PASS or FAIL with the number of checks compared |
| `statistics_vectors.py` | Writes the fixed arrays and NumPy's answers that the engine's statistics tests compare against |

## Setup

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python fixtures.py
```

`python fixtures.py --record` rewrites the recorded reference values. Use it only when a fixture's case changes, and review the difference before committing.
