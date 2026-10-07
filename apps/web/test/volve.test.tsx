import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DEMO_CASE, VOLVE_CASE, formatNumber, runCase, type RunResult } from "@poros/engine";
import { Methods } from "../src/components/methods";
import { VOLVE_REFERENCES, VOLVE_RESULT, VOLVE_SOURCES, volveRows } from "../src/lib/volve";

afterEach(cleanup);

const result = runCase(VOLVE_CASE) as RunResult;

describe("the Volve case", () => {
  it("is the case the workspace opens on", () => {
    expect(DEMO_CASE).toBe(VOLVE_CASE);
    expect(result.ok).toBe(true);
  });

  it("states the result the engine gives, with the Directorate's figure inside it", () => {
    expect(formatNumber(result.summary.p90)).toBe(VOLVE_RESULT.p90);
    expect(formatNumber(result.summary.p50)).toBe(VOLVE_RESULT.p50);
    expect(formatNumber(result.summary.p10)).toBe(VOLVE_RESULT.p10);
    const above = (limit: number) => Array.from(result.values).filter((value) => value > limit).length / result.values.length;
    expect(Math.round(above(VOLVE_REFERENCES.directorate) * 100)).toBe(VOLVE_RESULT.directorateExceedance);
    expect(result.summary.p90).toBeLessThan(VOLVE_REFERENCES.directorate);
    expect(result.summary.p10).toBeGreaterThan(VOLVE_REFERENCES.directorate);
    expect(result.summary.p10).toBeLessThan(VOLVE_REFERENCES.operatorModel);
  });

  it("gives every input and the correlation a basis, with the entered values read from the case", () => {
    const rows = volveRows();
    expect(rows.map((row) => row.key)).toEqual(["area", "grossThickness", "ntg", "porosity", "sw", "boi", "correlation"]);
    expect(rows[0].entered).toBe("Lognormal: P90 (low) 4.50 km², P50 5.20 km², P10 (high) 6.00 km²");
    expect(rows[1].entered).toContain("PERT: ");
    expect(rows[1].basis).toContain("Statoil's 1993 discovery report");
    expect(rows[5].entered).toContain("PERT: ");
    expect(rows[5].entered).toContain("1.45 rm³/Sm³");
    expect(rows[6].entered).toBe("Rank correlation −0.38");
    for (const row of rows) expect(row.basis.length).toBeGreaterThan(40);
  });

  it("is described on the Methods page with its sources and the data licence", () => {
    const { container } = render(<Methods />);
    const section = container.querySelector("#volve")!.closest("section")!;
    const text = section.textContent!;
    expect(text).toContain(`P90 ${VOLVE_RESULT.p90}, P50 ${VOLVE_RESULT.p50} and P10 ${VOLVE_RESULT.p10} million Sm³`);
    expect(text).toContain("18.70 million Sm³");
    expect(text).toContain("21.97");
    expect(text).toContain("Equinor Open Data Licence");
    const links = Array.from(section.querySelectorAll("[data-volve-sources] a")).map((a) => a.getAttribute("href"));
    expect(links).toEqual(Object.values(VOLVE_SOURCES).flatMap((source) => (source.href ? [source.href] : [])));
    expect(section.querySelectorAll("[data-volve-sources] li")).toHaveLength(Object.keys(VOLVE_SOURCES).length);
    expect(text).toContain("Statoil (1993), discovery evaluation report");
    expect(text).toContain("mean of 10.33");
    expect(text).not.toContain("rest on judgement");
    expect(section.querySelectorAll("tbody tr")).toHaveLength(7);
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });
});
