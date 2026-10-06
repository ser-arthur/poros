import { UNITS, formatCount, formatNumber, type CorrelatableKey, type RunResult } from "@poros/engine";

export const SHORT_NAMES: Readonly<Record<CorrelatableKey, string>> = {
  area: "Area",
  grossThickness: "Thickness",
  ntg: "NTG",
  porosity: "Porosity",
  sw: "Sw",
  boi: "Boi",
  density: "Density",
};

export const SHORT_IN_TEXT: Readonly<Record<CorrelatableKey, string>> = {
  area: "area",
  grossThickness: "thickness",
  ntg: "NTG",
  porosity: "porosity",
  sw: "Sw",
  boi: "Boi",
  density: "density",
};

export function pairName(a: CorrelatableKey, b: CorrelatableKey): string {
  return `${SHORT_NAMES[a]} and ${SHORT_IN_TEXT[b]}`;
}

export function listOf(keys: readonly CorrelatableKey[]): string {
  const names = keys.map((key, i) => (i === 0 ? SHORT_NAMES[key] : SHORT_IN_TEXT[key]));
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function unitLabel(unit: string): string {
  return UNITS[unit as keyof typeof UNITS]?.label ?? unit;
}

export function unitButtonLabel(name: string, unit: string): string {
  const shown = unitLabel(unit);
  const full = UNITS[unit as keyof typeof UNITS]?.name ?? unit;
  return shown.toLowerCase() === full.toLowerCase() ? `${name} unit: ${shown}` : `${name} unit: ${shown}, ${full}`;
}

export function quantityText(value: number, unit: string): string {
  const number = formatNumber(value);
  if (unit === "fraction") return number;
  if (unit === "percent") return `${number}%`;
  return `${number} ${unitLabel(unit)}`;
}

export const SAMPLING_NAMES = { lhs: "Latin Hypercube", mc: "Monte Carlo" } as const;

export function provenanceLines(result: RunResult): string[] {
  const unit = UNITS[result.unit];
  const basis = unit.dimension === "mass" ? "Stock-tank oil mass, from volumes at" : "Stock-tank volumes at";
  return [
    `${basis} ${result.standardConditions}; results in ${unit.name}.`,
    `${formatCount(result.runs)} runs, seed ${result.seed}, ${SAMPLING_NAMES[result.sampling]}, Poros engine ${result.engineVersion}.`,
  ];
}
