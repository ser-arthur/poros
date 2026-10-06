import json
import sys
from pathlib import Path

import numpy as np
from scipy import stats

from poros_reference import order_statistic_interval

PERCENTILES = [0, 0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 1]


def describe(values):
    return {
        "values": values.tolist(),
        "percentiles": {str(p): float(np.percentile(values, 100 * p)) for p in PERCENTILES},
        "mean": float(values.mean()),
        "sd": float(values.std(ddof=1)),
        "intervals": {str(p): [float(v) for v in order_statistic_interval(values, p)] for p in (0.1, 0.5, 0.9)},
    }


def main(target):
    rng = np.random.default_rng(11)
    lognormal = rng.lognormal(5.3, 0.4, 1001)
    partner = lognormal * rng.lognormal(0, 0.5, 1001)
    normal = np.random.default_rng(12).normal(-3.0, 7.5, 2000)
    ties = np.array([3, 1, 4, 1, 5, 9, 2, 6, 5, 3], dtype=float)
    ties_partner = np.array([2, 7, 1, 8, 2, 8, 1, 8, 2, 8], dtype=float)
    vectors = {
        "lognormal": describe(lognormal),
        "normal": describe(normal),
        "ties": describe(ties),
        "rank": {
            "lognormal": {"partner": partner.tolist(), "spearman": float(stats.spearmanr(lognormal, partner).statistic), "pearson": float(stats.pearsonr(lognormal, partner).statistic)},
            "ties": {"partner": ties_partner.tolist(), "spearman": float(stats.spearmanr(ties, ties_partner).statistic), "ranks": (stats.rankdata(ties) - 1).tolist()},
        },
    }
    Path(target).write_text(json.dumps(vectors, indent=1) + "\n")


if __name__ == "__main__":
    default = Path(__file__).resolve().parent.parent / "packages" / "engine" / "test" / "fixtures" / "numpy-statistics.json"
    main(sys.argv[1] if len(sys.argv) > 1 else default)
