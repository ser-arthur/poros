import { describe, expect, it } from "vitest";
import { FIXTURES } from "../src/benchmark";
import { EG556N_CASE, VOLVE_CASE } from "../src/cases";
import { LINK_PREFIX, decodeShareLink, encodeShareLink, fromBase64Url, parseCase, toBase64Url } from "../src/schema";
import { stream } from "../src/rng";
import type { Case } from "../src/types";

const examples: [string, Case][] = [["Volve", VOLVE_CASE], ["EG556N", EG556N_CASE], ...FIXTURES.map((fixture): [string, Case] => [fixture.id, fixture.case])];

describe("share links", () => {
  it("covers both shipped cases and all eleven fixture cases", () => {
    expect(examples).toHaveLength(13);
  });

  it.each(examples)("round-trips the %s case unchanged", (_name, c) => {
    const link = encodeShareLink(c);
    expect(link.startsWith(LINK_PREFIX)).toBe(true);
    expect(link).toMatch(/^c1\.[A-Za-z0-9_-]+$/);
    const back = decodeShareLink(`#${link}`);
    expect(back).toEqual({ ok: true, case: c });
    expect(JSON.stringify((back as { case: Case }).case)).toBe(JSON.stringify(c));
  });

  it("keeps the shipped cases' links short enough to share", () => {
    expect(encodeShareLink(VOLVE_CASE).length).toBeLessThan(600);
    expect(encodeShareLink(EG556N_CASE).length).toBeLessThan(600);
  });

  it("rejects a link that is not a Poros case", () => {
    const message = "This link does not hold a Poros case. Check that it was copied in full.";
    for (const fragment of ["#", "#x1.abc", "#c1.@@@", "#c1.AAAA", encodeShareLink(EG556N_CASE).slice(0, 40)]) {
      expect(decodeShareLink(fragment)).toEqual({ ok: false, error: { path: "", message } });
    }
  });

  it("encodes and decodes base64url for every length", () => {
    const rng = stream(1, "bytes");
    for (let length = 0; length < 70; length++) {
      const bytes = Uint8Array.from({ length }, () => rng.nextIndex(256));
      expect(Array.from(fromBase64Url(toBase64Url(bytes))!)).toEqual(Array.from(bytes));
    }
  });
});

describe("parsing", () => {
  const broken = (edit: (raw: Record<string, any>) => void) => {
    const raw = structuredClone(EG556N_CASE) as unknown as Record<string, any>;
    edit(raw);
    return parseCase(raw);
  };

  it("accepts every example case", () => {
    for (const [, c] of examples) expect(parseCase(c)).toEqual({ ok: true, case: c });
  });

  it("names the field when a case is invalid", () => {
    const cases: [(raw: Record<string, any>) => void, string, string][] = [
      [(raw) => (raw.meta = "x"), "meta", "meta must be an object."],
      [(raw) => (raw.meta.name = 3), "meta.name", "meta.name must be text."],
      [(raw) => (raw.meta.notes = 3), "meta.notes", "meta.notes must be text."],
      [(raw) => (raw.units.preset = "mars"), "units.preset", "units.preset must be one of uk, us, middle-east, norway, canada."],
      [(raw) => (raw.units.output = "km2"), "units.output", "units.output must be a volume or mass unit."],
      [(raw) => delete raw.inputs.sw, "inputs.sw", "inputs.sw is missing."],
      [(raw) => (raw.inputs.area.unit = "m"), "inputs.area.unit", "inputs.area.unit must be an area unit."],
      [(raw) => (raw.inputs.porosity.bounds = 3), "inputs.porosity.bounds", "inputs.porosity.bounds must be an object."],
      [(raw) => (raw.inputs.ntg.dist.type = "gamma"), "inputs.ntg.dist.type", "inputs.ntg.dist.type must be one of fixed, lognormal, normal, beta, triangular, pert, uniform."],
      [(raw) => delete raw.inputs.ntg.dist.p10, "inputs.ntg.dist.p10", "inputs.ntg.dist.p10 is missing."],
      [(raw) => (raw.inputs.boi.dist = { type: "triangular", min: 1, max: 1.2 }), "inputs.boi.dist.mode", "inputs.boi.dist.mode is missing."],
      [(raw) => (raw.inputs.density = { unit: "km2", dist: { type: "fixed", value: 1 } }), "inputs.density.unit", "inputs.density.unit must be a density unit."],
      [(raw) => (raw.correlations = {}), "correlations", "correlations must be a list."],
      [(raw) => (raw.correlations[1].b = "gor"), "correlations.1.b", "correlations.1.b must name an input."],
      [(raw) => delete raw.correlations[2].spearman, "correlations.2.spearman", "correlations.2.spearman is missing."],
      [(raw) => delete raw.simulation.seed, "simulation.seed", "simulation.seed is missing."],
      [(raw) => (raw.simulation.sampling = "sobol"), "simulation.sampling", "simulation.sampling must be lhs or mc."],
    ];
    for (const [edit, path, message] of cases) {
      expect(broken(edit)).toEqual({ ok: false, error: { path, message } });
    }
  });

  it("keeps entry values for the validator to judge", () => {
    const result = broken((raw) => (raw.inputs.area.dist.p10 = null));
    expect(result.ok).toBe(true);
  });

  it("explains files that are not cases or come from a newer version", () => {
    expect(parseCase(null)).toEqual({ ok: false, error: { path: "", message: "This file is not a Poros case." } });
    expect(parseCase([1, 2])).toEqual({ ok: false, error: { path: "", message: "This file is not a Poros case." } });
    expect(broken((raw) => (raw.schema = 2))).toEqual({
      ok: false,
      error: { path: "schema", message: "This case was saved by a newer version of Poros (schema 2). Update Poros to open it." },
    });
    expect(broken((raw) => (raw.schema = 0))).toEqual({
      ok: false,
      error: { path: "schema", message: "This case uses an unknown schema version (0)." },
    });
  });
});
