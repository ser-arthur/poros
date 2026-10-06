import json
import sys

import numpy as np
from scipy import optimize, stats

FOOT = 0.3048
BARREL = 42 * 3.785411784e-3
WATER_60F = 999.016

TO_SI = {
    "m2": 1.0, "km2": 1e6, "ha": 1e4, "acre": 43560 * FOOT ** 2, "ft2": FOOT ** 2, "mi2": (5280 * FOOT) ** 2,
    "m": 1.0, "ft": FOOT,
    "fraction": 1.0, "percent": 0.01,
    "rm3/Sm3": 1.0, "rb/STB": 1.0,
    "kg/m3": 1.0, "t/m3": 1000.0, "sg": WATER_60F,
    "Sm3": 1.0, "e3Sm3": 1e3, "e6Sm3": 1e6, "e9Sm3": 1e9, "m3": 1.0, "e3m3": 1e3, "e6m3": 1e6,
    "bbl": BARREL, "Mbbl": 1e3 * BARREL, "MMbbl": 1e6 * BARREL,
    "STB": BARREL, "MSTB": 1e3 * BARREL, "MMSTB": 1e6 * BARREL, "BSTB": 1e9 * BARREL,
    "t": 1e3, "kt": 1e6, "Mt": 1e9,
}
MASS_UNITS = {"t", "kt", "Mt"}
PRESET_VOLUME = {"uk": "MMSTB", "us": "MMSTB", "middle-east": "MMSTB", "norway": "e6Sm3", "canada": "e6m3"}
LIMITS = {
    "area": (0.0, np.inf), "grossThickness": (0.0, np.inf), "ntg": (0.0, 1.0), "porosity": (0.0, 1.0),
    "sw": (0.0, 1.0), "boi": (1.0, np.inf), "density": (0.0, np.inf),
}
ORDER = ["area", "grossThickness", "ntg", "porosity", "sw", "boi", "density"]
STREAM = {key: index + 1 for index, key in enumerate(ORDER)}
Z90 = stats.norm.ppf(0.9)


def beta_from_percentiles(q10, q90):
    def residual(log_ab):
        a, b = np.exp(log_ab)
        return [stats.beta.ppf(0.1, a, b) - q10, stats.beta.ppf(0.9, a, b) - q90]

    centre = (q10 + q90) / 2
    solution = optimize.root(residual, np.log([centre * 20, (1 - centre) * 20]), tol=1e-12)
    if np.max(np.abs(solution.fun)) > 1e-10:
        raise ValueError("no beta distribution reproduces these percentiles")
    return np.exp(solution.x)


def build(dist, low, high):
    kind = dist["type"]
    if kind == "lognormal":
        if "mean" in dist:
            variance = np.log1p((dist["sd"] / dist["mean"]) ** 2)
            return stats.lognorm(np.sqrt(variance), scale=dist["mean"] / np.sqrt(1 + (dist["sd"] / dist["mean"]) ** 2))
        sigma = (np.log(dist["p10"]) - np.log(dist["p90"])) / (2 * Z90)
        return stats.lognorm(sigma, scale=np.sqrt(dist["p90"] * dist["p10"]))
    if kind == "normal":
        if "mean" in dist:
            return stats.norm(dist["mean"], dist["sd"])
        return stats.norm((dist["p90"] + dist["p10"]) / 2, (dist["p10"] - dist["p90"]) / (2 * Z90))
    if kind == "beta":
        span = high - low
        if "mean" in dist:
            m, s = (dist["mean"] - low) / span, dist["sd"] / span
            k = m * (1 - m) / s ** 2 - 1
            return stats.beta(m * k, (1 - m) * k, loc=low, scale=span)
        a, b = beta_from_percentiles((dist["p90"] - low) / span, (dist["p10"] - low) / span)
        return stats.beta(a, b, loc=low, scale=span)
    if kind == "triangular":
        span = dist["max"] - dist["min"]
        return stats.triang((dist["mode"] - dist["min"]) / span, loc=dist["min"], scale=span)
    if kind == "pert":
        span = dist["max"] - dist["min"]
        return stats.beta(1 + 4 * (dist["mode"] - dist["min"]) / span, 1 + 4 * (dist["max"] - dist["mode"]) / span, loc=dist["min"], scale=span)
    if kind == "uniform":
        return stats.uniform(dist["min"], dist["max"] - dist["min"])
    raise ValueError(kind)


def limits_for(key, entry):
    low, high = (limit / TO_SI[entry["unit"]] for limit in LIMITS[key])
    bounds = entry.get("bounds", {})
    return max(low, bounds.get("min", low)), min(high, bounds.get("max", high))


def sample_input(key, entry, n, seed, sampling):
    dist = entry["dist"]
    if dist["type"] == "fixed":
        return np.full(n, float(dist["value"])) * TO_SI[entry["unit"]]
    rng = np.random.default_rng([seed, STREAM[key]])
    u = (rng.permutation(n) + rng.random(n)) / n if sampling == "lhs" else rng.random(n)
    physical_low, physical_high = (limit / TO_SI[entry["unit"]] for limit in LIMITS[key])
    low, high = limits_for(key, entry)
    model = build(dist, physical_low, physical_high)
    lower, upper = model.cdf(low), model.cdf(high)
    return model.ppf(lower + u * (upper - lower)) * TO_SI[entry["unit"]]


def iman_conover(columns, pairs, seed):
    involved = [key for key in ORDER if any(key in (pair["a"], pair["b"]) for pair in pairs)]
    if not involved:
        return columns
    index = {key: i for i, key in enumerate(involved)}
    target = np.eye(len(involved))
    for pair in pairs:
        i, j = index[pair["a"]], index[pair["b"]]
        target[i, j] = target[j, i] = 2 * np.sin(np.pi * pair["spearman"] / 6)
    rng = np.random.default_rng([seed, 0])
    n = len(columns[involved[0]])
    scores = stats.norm.ppf(np.arange(1, n + 1) / (n + 1))
    s = np.column_stack([rng.permutation(scores) for _ in involved])
    sample_factor = np.linalg.cholesky(np.corrcoef(s, rowvar=False))
    t = s @ np.linalg.inv(sample_factor).T @ np.linalg.cholesky(target).T
    out = dict(columns)
    for j, key in enumerate(involved):
        reordered = np.empty(n)
        reordered[np.argsort(t[:, j])] = np.sort(columns[key])
        out[key] = reordered
    return out


def run(case):
    simulation = case["simulation"]
    n, seed, sampling = simulation["runs"], simulation["seed"], simulation["sampling"]
    columns = {key: sample_input(key, entry, n, seed, sampling) for key, entry in case["inputs"].items()}
    columns = iman_conover(columns, case.get("correlations", []), seed)
    standard = columns["area"] * columns["grossThickness"] * columns["ntg"] * columns["porosity"] * (1 - columns["sw"]) / columns["boi"]
    unit = case["units"].get("output") or PRESET_VOLUME[case["units"]["preset"]]
    values = standard * columns["density"] / TO_SI[unit] if unit in MASS_UNITS else standard / TO_SI[unit]
    return values, columns


def summary(values):
    p90, p50, p10 = np.percentile(values, [10, 50, 90])
    return {"p90": float(p90), "p50": float(p50), "p10": float(p10), "mean": float(values.mean()), "sd": float(values.std(ddof=1))}


def order_statistic_interval(values, p, z=stats.norm.ppf(0.9995)):
    ordered, n = np.sort(values), len(values)
    half = z * np.sqrt(n * p * (1 - p))
    return ordered[max(int(np.floor(n * p - half)) - 1, 0)], ordered[min(int(np.ceil(n * p + half)) - 1, n - 1)]


def rank_correlation(columns, a, b):
    return float(stats.spearmanr(columns[a], columns[b]).statistic)


if __name__ == "__main__":
    with open(sys.argv[1]) as handle:
        values, _ = run(json.load(handle))
    print(json.dumps(summary(values), indent=2))
