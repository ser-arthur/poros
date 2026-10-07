import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ENGINE_VERSION, PRESETS, formatNumber } from "@poros/engine";
import { Methods } from "../src/components/methods";
import { TERMS, TERM_IDS } from "../src/lib/explainers";

afterEach(cleanup);

describe("the Methods page", () => {
  it("has every section, linked from its contents", () => {
    const { container } = render(<Methods />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      "The model",
      "The Volve case",
      "Distributions",
      "Physical limits",
      "Units and constants",
      "Sampling",
      "Correlation",
      "Statistics",
      "Sensitivity",
      "Validation",
      "Reproducibility",
      "Terms",
      "Sources",
    ]);
    const links = Array.from(container.querySelectorAll('nav[aria-label="On this page"] a')).map((a) => a.getAttribute("href"));
    for (const heading of container.querySelectorAll("h2")) expect(links).toContain(`#${heading.id}`);
    expect(container.textContent).toContain(`It describes engine ${ENGINE_VERSION}.`);
  });

  it("gives the long form of all fourteen one-liners", () => {
    const { container } = render(<Methods />);
    const terms = container.querySelectorAll("[data-term]");
    expect(terms).toHaveLength(14);
    for (const id of TERM_IDS) {
      const entry = container.querySelector(`[data-term="${id}"]`)!;
      expect(entry.textContent).toContain(TERMS[id].text);
      const target = entry.querySelector("a")!.getAttribute("href")!;
      expect(container.querySelector(target)).not.toBeNull();
    }
  });

  it("states the constants, presets and number rule the engine uses", () => {
    const { container } = render(<Methods />);
    const text = container.textContent!;
    for (const fact of ["6.289811", "7,758.367", "247.105", "999.016 kg/m³", "1.2815515655446004", "n·p ± 3.29·√(n·p·(1 − p))", "ρ = 2 sin(π ρₛ / 6)"]) {
      expect(text).toContain(fact);
    }
    for (const preset of Object.values(PRESETS)) expect(text).toContain(preset.standardConditions);
    expect(text).toContain(`196.94 reads ${formatNumber(196.94)}, 19.95 reads ${formatNumber(19.95)} and 0.229 reads ${formatNumber(0.229)}`);
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });
});
