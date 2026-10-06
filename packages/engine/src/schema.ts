import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { INPUT_DIMENSION, PRESETS, UNITS, isUnitId } from "./units";
import { ALL_KEYS, INPUT_KEYS, type Case, type CorrelatableKey, type DistributionType } from "./types";

export const SCHEMA_VERSION = 1;
export const LINK_PREFIX = "c1.";

export type ParseError = { path: string; message: string };
export type ParseResult = { ok: true; case: Case } | { ok: false; error: ParseError };

const DISTRIBUTION_FIELDS: Readonly<Record<DistributionType, readonly (readonly string[])[]>> = {
  fixed: [["value"]],
  lognormal: [["p90", "p10"], ["mean", "sd"]],
  normal: [["p90", "p10"], ["mean", "sd"]],
  beta: [["p90", "p10"], ["mean", "sd"]],
  triangular: [["min", "mode", "max"]],
  pert: [["min", "mode", "max"]],
  uniform: [["min", "max"]],
};

const UNIT_KINDS: Readonly<Record<string, string>> = {
  area: "an area unit",
  length: "a length unit",
  fraction: "a fraction or percent unit",
  fvf: "a formation volume factor unit",
  density: "a density unit",
};

class SchemaError extends Error {
  constructor(readonly path: string, message: string) {
    super(message);
  }
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

function object(value: unknown, path: string): Json {
  if (!isObject(value)) throw new SchemaError(path, `${path} must be an object.`);
  return value;
}

function text(value: unknown, path: string): void {
  if (typeof value !== "string") throw new SchemaError(path, `${path} must be text.`);
}

function present(source: Json, key: string, path: string): void {
  if (!(key in source)) throw new SchemaError(`${path}.${key}`, `${path}.${key} is missing.`);
}

function checkInput(key: CorrelatableKey, value: unknown): void {
  const path = `inputs.${key}`;
  const input = object(value, path);
  if (!isUnitId(input.unit) || UNITS[input.unit].dimension !== INPUT_DIMENSION[key]) {
    throw new SchemaError(`${path}.unit`, `${path}.unit must be ${UNIT_KINDS[INPUT_DIMENSION[key]]}.`);
  }
  if ("bounds" in input) object(input.bounds, `${path}.bounds`);
  const dist = object(input.dist, `${path}.dist`);
  const type = dist.type as DistributionType;
  if (!Object.prototype.hasOwnProperty.call(DISTRIBUTION_FIELDS, type)) {
    throw new SchemaError(`${path}.dist.type`, `${path}.dist.type must be one of ${Object.keys(DISTRIBUTION_FIELDS).join(", ")}.`);
  }
  const modes = DISTRIBUTION_FIELDS[type];
  const mode = modes.find((fields) => fields.some((field) => field in dist)) ?? modes[0];
  for (const field of mode) present(dist, field, `${path}.dist`);
}

export function parseCase(value: unknown): ParseResult {
  try {
    if (!isObject(value) || typeof value.schema !== "number") throw new SchemaError("", "This file is not a Poros case.");
    if (value.schema > SCHEMA_VERSION) {
      throw new SchemaError("schema", `This case was saved by a newer version of Poros (schema ${value.schema}). Update Poros to open it.`);
    }
    if (value.schema !== SCHEMA_VERSION) throw new SchemaError("schema", `This case uses an unknown schema version (${value.schema}).`);
    const meta = object(value.meta, "meta");
    text(meta.name, "meta.name");
    text(meta.createdAt, "meta.createdAt");
    if ("notes" in meta) text(meta.notes, "meta.notes");
    const units = object(value.units, "units");
    if (typeof units.preset !== "string" || !Object.prototype.hasOwnProperty.call(PRESETS, units.preset)) {
      throw new SchemaError("units.preset", `units.preset must be one of ${Object.keys(PRESETS).join(", ")}.`);
    }
    if ("output" in units && !(isUnitId(units.output) && ["volume", "mass"].includes(UNITS[units.output].dimension))) {
      throw new SchemaError("units.output", "units.output must be a volume or mass unit.");
    }
    const inputs = object(value.inputs, "inputs");
    for (const key of INPUT_KEYS) {
      present(inputs, key, "inputs");
      checkInput(key, inputs[key]);
    }
    if ("density" in inputs) checkInput("density", inputs.density);
    if (!Array.isArray(value.correlations)) throw new SchemaError("correlations", "correlations must be a list.");
    value.correlations.forEach((entry, index) => {
      const path = `correlations.${index}`;
      const pair = object(entry, path);
      for (const side of ["a", "b"]) {
        if (!ALL_KEYS.includes(pair[side] as CorrelatableKey)) {
          throw new SchemaError(`${path}.${side}`, `${path}.${side} must name an input.`);
        }
      }
      present(pair, "spearman", path);
    });
    const simulation = object(value.simulation, "simulation");
    present(simulation, "runs", "simulation");
    present(simulation, "seed", "simulation");
    if (simulation.sampling !== "lhs" && simulation.sampling !== "mc") {
      throw new SchemaError("simulation.sampling", "simulation.sampling must be lhs or mc.");
    }
    return { ok: true, case: value as unknown as Case };
  } catch (error) {
    if (error instanceof SchemaError) return { ok: false, error: { path: error.path, message: error.message } };
    throw error;
  }
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LOOKUP = new Map([...ALPHABET].map((character, index) => [character, index]));

export function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const size = Math.min(3, bytes.length - i);
    for (let j = 0; j <= size; j++) out += ALPHABET[(chunk >> (18 - 6 * j)) & 63];
  }
  return out;
}

export function fromBase64Url(textValue: string): Uint8Array | null {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of textValue) {
    const value = LOOKUP.get(character);
    if (value === undefined) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return Uint8Array.from(bytes);
}

export function encodeShareLink(c: Case): string {
  return LINK_PREFIX + toBase64Url(deflateSync(strToU8(JSON.stringify(c)), { level: 9 }));
}

export function decodeShareLink(fragment: string): ParseResult {
  const body = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  const broken: ParseResult = { ok: false, error: { path: "", message: "This link does not hold a Poros case. Check that it was copied in full." } };
  if (!body.startsWith(LINK_PREFIX)) return broken;
  const bytes = fromBase64Url(body.slice(LINK_PREFIX.length));
  if (!bytes) return broken;
  try {
    return parseCase(JSON.parse(strFromU8(inflateSync(bytes))));
  } catch {
    return broken;
  }
}
