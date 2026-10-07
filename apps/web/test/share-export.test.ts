import { describe, expect, it } from "vitest";
import { EG556N_CASE, parseCase, runCase, type Case } from "@poros/engine";
import { caseFileName, caseJson, runsCsvParts, runsFileName, runsHeader, slug } from "../src/lib/export";
import { caseFromHash, hashFor, shareUrl } from "../src/lib/share";

describe("share links in the address", () => {
  it("round-trips the whole case through the hash", () => {
    const c: Case = { ...EG556N_CASE, simulation: { runs: 50_000, seed: 7, sampling: "mc" } };
    const hash = hashFor(c);
    expect(hash.startsWith("#c1.")).toBe(true);
    const parsed = caseFromHash(hash);
    expect(parsed).toEqual({ kind: "case", value: c });
    expect(shareUrl(c, { origin: "https://poros.sintim.studio", pathname: "/" })).toBe(`https://poros.sintim.studio/${hash}`);
  });

  it("ignores an empty or unrelated hash and explains a broken one", () => {
    expect(caseFromHash("")).toEqual({ kind: "none" });
    expect(caseFromHash("#results")).toEqual({ kind: "none" });
    const broken = caseFromHash("#c1.not-a-case");
    expect(broken.kind).toBe("error");
  });
});

describe("exports", () => {
  it("names files from the case and writes JSON that parses back", () => {
    expect(slug("EG556N demo field")).toBe("eg556n-demo-field");
    expect(slug("Ñandú / Field #2")).toBe("nandu-field-2");
    expect(slug("***")).toBe("case");
    expect(caseFileName(EG556N_CASE)).toBe("poros-eg556n-demo-field.json");
    const parsed = parseCase(JSON.parse(caseJson(EG556N_CASE)));
    expect(parsed).toEqual({ ok: true, case: EG556N_CASE });
  });

  it("writes one CSV row per run with every input and the result at full precision", () => {
    const c: Case = { ...EG556N_CASE, simulation: { runs: 2_500, seed: 3, sampling: "lhs" } };
    const result = runCase(c, { columns: true });
    if (!result.ok) throw new Error("run failed");
    expect(runsFileName(result)).toBe("poros-eg556n-demo-field-seed3-runs.csv");
    expect(runsHeader(result).header).toBe(
      "Run,Area (km²),Gross thickness (m),Net-to-gross (fraction),Porosity (fraction),Water saturation (fraction),Boi (rm³/Sm³),STOIIP (MMSTB at 60 °F and 14.696 psia)",
    );
    const rows = runsCsvParts(result, 1_000).join("").trimEnd().split("\n");
    expect(rows).toHaveLength(2_501);
    const last = rows[2_500].split(",").map(Number);
    expect(last[0]).toBe(2_500);
    expect(last[1]).toBe(result.columns!.area![2_499]);
    expect(last[7]).toBe(result.values[2_499]);
  });
});
