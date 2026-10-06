import argparse
import json
import sys
from pathlib import Path

from poros_reference import order_statistic_interval, rank_correlation, run, summary

FIXTURES = Path(__file__).resolve().parent.parent / "packages" / "engine" / "src" / "fixtures" / "benchmarks.json"
RECORD_TOLERANCE = 1e-6


def statistic(name, values, columns):
    if name.startswith("rank:"):
        _, a, b = name.split(":")
        return rank_correlation(columns, a, b)
    return summary(values)[name]


def within(value, check, values):
    band = check["band"]
    expected = check["expected"]
    if band["kind"] == "relative":
        return abs(value - expected) <= band["tolerance"] * abs(expected)
    if band["kind"] == "absolute":
        return abs(value - expected) <= band["tolerance"]
    if check["statistic"] == "mean":
        half = 3.2905267314919255 * values.std(ddof=1) / len(values) ** 0.5
        return abs(value - expected) <= half
    p = {"p90": 0.1, "p50": 0.5, "p10": 0.9}[check["statistic"]]
    low, high = order_statistic_interval(values, p)
    return low <= expected <= high


def main():
    parser = argparse.ArgumentParser(description="Run every benchmark fixture through the NumPy reference.")
    parser.add_argument("--record", action="store_true", help="write the reference values into the fixture file")
    args = parser.parse_args()
    fixtures = json.loads(FIXTURES.read_text())
    expected_checks = sum(len(fixture["checks"]) for fixture in fixtures)
    failures = []
    compared = 0
    for fixture in fixtures:
        values, columns = run(fixture["case"])
        for check in fixture["checks"]:
            value = statistic(check["statistic"], values, columns)
            agrees = within(value, check, values)
            wanted = check["expectedVerdict"] == "PASS"
            if agrees != wanted:
                failures.append(f"{fixture['id']} {check['statistic']}: reference {value:.6g} gives {'PASS' if agrees else 'outside the band'}, expected {check['expectedVerdict']}")
            if args.record:
                check["reference"] = value
            elif abs(value - check["reference"]) > RECORD_TOLERANCE * max(abs(check["reference"]), 1e-12):
                failures.append(f"{fixture['id']} {check['statistic']}: reference {value!r} differs from recorded {check['reference']!r}")
            compared += 1
            print(f"{fixture['id']:16} {check['statistic']:18} expected {check['expected']:>12.6g}  reference {value:>12.6g}  {check['expectedVerdict']}")
    if args.record:
        FIXTURES.write_text(json.dumps(fixtures, indent=2, ensure_ascii=False) + "\n")
    print(f"\nCompared {compared} of {expected_checks} checks.")
    if compared != expected_checks or compared == 0:
        failures.append(f"compared {compared} checks, expected {expected_checks}")
    for failure in failures:
        print(f"FAIL {failure}")
    print("FAIL" if failures else "PASS")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
