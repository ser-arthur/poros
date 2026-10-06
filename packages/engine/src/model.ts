import { UNITS, isMassUnit } from "./units";
import type { InputKey, OutputUnit } from "./types";

export type Columns = Record<InputKey, Float64Array>;
export type Point = Record<InputKey, number>;

export function standardVolume(columns: Columns): Float64Array {
  const { area, grossThickness, ntg, porosity, sw, boi } = columns;
  const n = area.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = (area[i] * grossThickness[i] * ntg[i] * porosity[i] * (1 - sw[i])) / boi[i];
  }
  return out;
}

export function standardVolumeAt(point: Point): number {
  return (point.area * point.grossThickness * point.ntg * point.porosity * (1 - point.sw)) / point.boi;
}

export function inOutputUnit(standard: Float64Array, unit: OutputUnit, density?: Float64Array): Float64Array {
  const factor = UNITS[unit].toSI;
  const out = new Float64Array(standard.length);
  if (isMassUnit(unit)) {
    if (!density) throw new Error(`Results in ${UNITS[unit].label} need an oil density.`);
    for (let i = 0; i < standard.length; i++) out[i] = (standard[i] * density[i]) / factor;
  } else {
    for (let i = 0; i < standard.length; i++) out[i] = standard[i] / factor;
  }
  return out;
}

export function outputAt(point: Point, unit: OutputUnit, density?: number): number {
  const standard = standardVolumeAt(point);
  if (isMassUnit(unit)) {
    if (density === undefined) throw new Error(`Results in ${UNITS[unit].label} need an oil density.`);
    return (standard * density) / UNITS[unit].toSI;
  }
  return standard / UNITS[unit].toSI;
}
