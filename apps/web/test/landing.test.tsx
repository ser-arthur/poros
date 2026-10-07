import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LINK_PREFIX } from "@poros/engine";
import { Landing } from "../src/components/landing";
import { PAGES } from "../src/components/site-shell";
import { countWord, landingData } from "../src/lib/landing";
import { VOLVE_RESULT } from "../src/lib/volve";

afterEach(cleanup);

const data = landingData();

describe("the front page", () => {
  it("shows the Volve result the engine gives, and the counts from the Benchmarks page", () => {
    expect(data.stats.map((stat) => stat.text)).toEqual([VOLVE_RESULT.p90, VOLVE_RESULT.p50, VOLVE_RESULT.p10]);
    expect(data.directorateChance).toBe(VOLVE_RESULT.directorateExceedance);
    expect(data.unit).toBe("million Sm³");
    expect(data.runs).toBe("200,000");
    expect([data.fixtures, data.checks, data.studies]).toEqual([9, 25, 4]);
    expect(countWord(4)).toBe("four");
    expect(data.curve[0].y).toBe(1);
    for (let i = 1; i < data.curve.length; i++) expect(data.curve[i].x).toBeGreaterThanOrEqual(data.curve[i - 1].x);
  });

  it("leads into the workspace and sends old case links there", () => {
    const { container } = render(<Landing data={data} />);
    expect(screen.getByRole("heading", { level: 1 }).querySelector("svg[aria-label=Poros]")).not.toBeNull();
    expect(container.querySelector("[data-landing-cta]")!.getAttribute("href")).toBe("/workspace");
    expect(container.querySelector("script")!.innerHTML).toContain(`#${LINK_PREFIX}`);
    expect(container.querySelector("script")!.innerHTML).toContain('location.replace("/workspace"+location.hash)');
    expect(container.querySelectorAll("svg[data-landing-chart]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-reference]")).toHaveLength(4);
    expect(container.textContent).toContain("9 tests, 25 checks");
    expect(container.textContent).toContain("Four published field studies");
    expect(container.textContent).toContain("Statoil's 1993 report on the discovery well");
    expect(container.textContent).not.toContain(String.fromCharCode(0x2014));
    expect(PAGES[0]).toEqual({ href: "/workspace", label: "Workspace" });
  });
});
