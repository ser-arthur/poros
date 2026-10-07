import type { Case } from "./types";

export const VOLVE_CASE: Case = {
  schema: 1,
  meta: { name: "Volve, Hugin Formation", createdAt: "2026-10-07" },
  units: { preset: "norway" },
  inputs: {
    area: { unit: "km2", dist: { type: "lognormal", p90: 4.5, p50: 5.2, p10: 6 } },
    grossThickness: { unit: "m", dist: { type: "pert", min: 18, mode: 27, max: 36 } },
    ntg: { unit: "fraction", dist: { type: "pert", min: 0.9, mode: 0.93, max: 0.96 } },
    porosity: { unit: "fraction", dist: { type: "pert", min: 0.2, mode: 0.22, max: 0.25 } },
    sw: { unit: "fraction", dist: { type: "pert", min: 0.16, mode: 0.18, max: 0.2 } },
    boi: { unit: "rm3/Sm3", dist: { type: "pert", min: 1.38, mode: 1.45, max: 1.5 } },
  },
  correlations: [{ a: "porosity", b: "sw", spearman: -0.38 }],
  simulation: { runs: 200_000, seed: 3, sampling: "lhs" },
};

export const EG556N_CASE: Case = {
  schema: 1,
  meta: { name: "EG556N demo field", createdAt: "2026-10-06" },
  units: { preset: "uk" },
  inputs: {
    area: { unit: "km2", dist: { type: "lognormal", p90: 10.61, p50: 14.55, p10: 19.95 } },
    grossThickness: { unit: "m", dist: { type: "lognormal", p90: 21.59, p50: 24.85, p10: 28.6 } },
    ntg: { unit: "fraction", dist: { type: "beta", p90: 0.517, p50: 0.655, p10: 0.777 } },
    porosity: { unit: "fraction", dist: { type: "beta", p90: 0.183, p50: 0.229, p10: 0.279 } },
    sw: { unit: "fraction", dist: { type: "beta", p90: 0.224, p50: 0.345, p10: 0.483 } },
    boi: { unit: "rm3/Sm3", dist: { type: "triangular", min: 1.0, mode: 1.1, max: 1.2 } },
  },
  correlations: [
    { a: "porosity", b: "sw", spearman: -0.5 },
    { a: "ntg", b: "porosity", spearman: 0.4 },
    { a: "ntg", b: "sw", spearman: -0.3 },
  ],
  simulation: { runs: 200_000, seed: 3, sampling: "lhs" },
};

export const DEMO_CASE: Case = VOLVE_CASE;
