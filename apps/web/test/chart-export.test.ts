import { afterEach, describe, expect, it } from "vitest";
import { EG556N_CASE, runCase } from "@poros/engine";
import { chartSvg, escapeXml, tableCsv } from "../src/lib/chart-export";
import { provenanceLines } from "../src/lib/labels";

afterEach(() => {
  document.body.innerHTML = "";
});

const meta = {
  caseName: "EG556N demo field",
  lines: ["Stock-tank volumes at 60 °F and 14.696 psia.", "200,000 runs, seed 3."],
  link: "https://poros.sintim.studio/#c1.x",
};

describe("chart export", () => {
  it("escapes text for XML", () => {
    expect(escapeXml(`a < b & "c" > d`)).toBe("a &lt; b &amp; &quot;c&quot; &gt; d");
  });

  it("writes a chart's data table as CSV with the case and conditions as comment lines", () => {
    document.body.innerHTML = `<table><caption>Share of runs, MMSTB</caption><thead><tr><th>From</th><th>Share, "of runs"</th></tr></thead><tbody><tr><td>100.0</td><td> 4.7%\n</td></tr></tbody></table>`;
    const csv = tableCsv(document.querySelector("table")!, meta);
    expect(csv.split("\n")).toEqual([
      "# Share of runs, MMSTB",
      "# EG556N demo field",
      "# Stock-tank volumes at 60 °F and 14.696 psia.",
      "# 200,000 runs, seed 3.",
      "# Case link: https://poros.sintim.studio/#c1.x",
      'From,"Share, ""of runs"""',
      "100.0,4.7%",
      "",
    ]);
  });

  it("builds a standalone SVG with the title, case, footer and resolved styles", async () => {
    document.documentElement.style.setProperty("--ground", "#000000");
    document.body.innerHTML = `<figure><div class="figure-body"><svg role="img" width="200" height="100" viewBox="0 0 200 100"><path class="x" d="M0 0H10" stroke="var(--data)" data-series="1"/><text class="axis-text">100 & up</text></svg><span data-export-text>P90 105.1</span></div></figure>`;
    const { svg, width, height } = await chartSvg(document.querySelector("figure")!, "Exceedance <curve>", meta);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain("<title>Exceedance &lt;curve&gt;</title>");
    expect(svg).toContain(">EG556N demo field</text>");
    expect(svg).toContain(">200,000 runs, seed 3.</text>");
    expect(svg).toContain(">P90 105.1</text>");
    expect(svg).toContain("100 &amp; up");
    expect(svg).not.toContain("var(--");
    expect(svg).not.toContain('class="');
    expect(svg).not.toContain("data-series");
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("parsererror")).toBeNull();
  });

  it("states the conditions and run behind every export", () => {
    const result = runCase({ ...EG556N_CASE, simulation: { runs: 2_000, seed: 3, sampling: "lhs" } });
    if (!result.ok) throw new Error("run failed");
    expect(provenanceLines(result)).toEqual([
      "Stock-tank volumes at 60 °F and 14.696 psia; results in million stock-tank barrels.",
      `2,000 runs, seed 3, Latin Hypercube, Poros engine ${result.engineVersion}.`,
    ]);
    const mass = runCase({
      ...EG556N_CASE,
      units: { preset: "uk", output: "Mt" },
      inputs: { ...EG556N_CASE.inputs, density: { unit: "kg/m3", dist: { type: "fixed", value: 850 } } },
      simulation: { runs: 2_000, seed: 3, sampling: "lhs" },
    });
    if (!mass.ok) throw new Error("run failed");
    expect(provenanceLines(mass)[0]).toBe("Stock-tank oil mass, from volumes at 60 °F and 14.696 psia; results in million tonnes.");
  });
});
