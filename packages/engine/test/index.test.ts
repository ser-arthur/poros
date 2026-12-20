import { describe, expect, it } from "vitest";
import * as engine from "../src/index";

describe("public interface", () => {
  it("exports what the app needs from one entry point", () => {
    const expected = [
      "runCase",
      "validateCase",
      "parseCase",
      "encodeShareLink",
      "decodeShareLink",
      "runBenchmarks",
      "FIXTURES",
      "DEMO_CASE",
      "VOLVE_CASE",
      "COURSE_CASE",
      "ENGINE_VERSION",
      "PRESETS",
      "UNITS",
      "formatNumber",
      "formatQuantity",
      "densityCurve",
      "INPUT_NAMES",
      "FIELD_LABELS",
    ];
    const missing = expected.filter((name) => !(name in engine));
    expect(missing).toEqual([]);
    expect(engine.runCase(engine.DEMO_CASE).ok).toBe(true);
  });
});
