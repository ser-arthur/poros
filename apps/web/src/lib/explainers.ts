export type TermId =
  | "lhs"
  | "mc"
  | "seed"
  | "runs"
  | "percentiles"
  | "exceedance"
  | "ratio"
  | "swanson"
  | "limits"
  | "correlation"
  | "gross-thickness"
  | "tornado"
  | "contribution"
  | "convergence";

export const TERMS: Readonly<Record<TermId, { concept: string; label: string; text: string }>> = {
  lhs: {
    concept: "Latin Hypercube sampling",
    label: "About Latin Hypercube sampling",
    text: "Splits each input's range into equal-probability slices and samples every slice once, so results settle in fewer runs.",
  },
  mc: {
    concept: "Monte Carlo sampling",
    label: "About Monte Carlo sampling",
    text: "Draws every input independently at random; simple and unbiased, but it needs more runs to settle than Latin Hypercube.",
  },
  seed: {
    concept: "Seed",
    label: "About the seed",
    text: "The same seed and inputs always give the same results, so any shared link can be checked.",
  },
  runs: {
    concept: "Number of runs",
    label: "About the number of runs",
    text: "More runs give steadier percentiles; the convergence chart shows when you have enough.",
  },
  percentiles: {
    concept: "P90 / P50 / P10",
    label: "About P90, P50 and P10",
    text: "P90 is the low case: a 90% chance the true volume is at least this large.",
  },
  exceedance: {
    concept: "Exceedance curve",
    label: "About the exceedance curve",
    text: "Read up from any volume to the curve to see the chance of finding at least that much.",
  },
  ratio: {
    concept: "P10/P90 ratio",
    label: "About the P10/P90 ratio",
    text: "How wide the uncertainty is; it narrows as appraisal data comes in.",
  },
  swanson: {
    concept: "Swanson's mean",
    label: "About Swanson's mean",
    text: "A quick mean from P90, P50 and P10; if it disagrees with the simulated mean, check the inputs.",
  },
  limits: {
    concept: "Physical limits",
    label: "About physical limits",
    text: "Fractions stay between 0 and 1 and Boi stays at or above 1.0, whatever distribution you choose.",
  },
  correlation: {
    concept: "Correlation",
    label: "About correlation",
    text: "Porosity, NTG and saturation come from the same logs, so they move together; ignoring that understates the range.",
  },
  "gross-thickness": {
    concept: "Gross thickness",
    label: "About gross thickness",
    text: "The full reservoir interval; net-to-gross then removes the non-reservoir part.",
  },
  tornado: {
    concept: "Swing tornado",
    label: "About the swing tornado",
    text: "How far each input alone moves the answer, from its own P90 to its own P10.",
  },
  contribution: {
    concept: "Contribution to variance",
    label: "About contribution to variance",
    text: "Which inputs create the uncertainty, and so which measurements would narrow it most.",
  },
  convergence: {
    concept: "Convergence chart",
    label: "About the convergence chart",
    text: "Shows the percentiles settling as runs accumulate; flat lines mean enough runs.",
  },
};

export const TERM_IDS = Object.keys(TERMS) as TermId[];

export const INPUT_NOTES = {
  area: "The map area of the reservoir that holds oil, inside the oil-water contact.",
  ntg: "The share of the gross interval that is reservoir rock able to hold and flow oil.",
  porosity: "The share of the rock's volume that is pore space.",
  sw: "The share of the pore space filled with water. Oil fills the rest.",
  boi: "How many volumes of reservoir oil shrink to one volume of stock-tank oil as gas leaves it on the way to surface.",
  density: "Stock-tank oil density, used only to turn volumes into tonnes.",
} as const;
