import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { COURSE_CASE, validateCase } from "@poros/engine";
import { caseReducer, type CaseAction } from "../src/lib/case-state";
import { InputsPanel } from "../src/components/inputs-panel";
import { areaTier, cloudPoints, grainRadius, netBands, trendLine, waterHeight } from "../src/components/marks";
import { Toast, type ToastTone } from "../src/components/messages";
import { TERMS } from "../src/lib/explainers";

afterEach(cleanup);

function Panel() {
  const [c, setC] = useState(COURSE_CASE);
  const dispatch = (action: CaseAction) => setC((current) => caseReducer(current, action));
  return <InputsPanel value={c} validation={validateCase(c)} result={null} resultCase={null} dispatch={dispatch} />;
}

function pearson(points: { x: number; y: number }[]): number {
  const n = points.length;
  const mx = points.reduce((sum, p) => sum + p.x, 0) / n;
  const my = points.reduce((sum, p) => sum - p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const p of points) {
    sxy += (p.x - mx) * (-p.y - my);
    sxx += (p.x - mx) ** 2;
    syy += (-p.y - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

describe("the marks drawn from values", () => {
  it("tilts each correlation cloud the way its target points, more steeply as it strengthens", () => {
    const targets = [-0.9, -0.5, -0.3, 0.3, 0.5, 0.9];
    const drawn = targets.map((rho) => pearson(cloudPoints(rho)));
    targets.forEach((rho, i) => expect(Math.sign(drawn[i]), `rho ${rho}`).toBe(Math.sign(rho)));
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]).toBeGreaterThan(drawn[i - 1]);
    for (const point of cloudPoints(0.5)) expect(point.y >= 3.2 && point.y <= 12.8).toBe(true);
    const ends = (rho: number) =>
      trendLine(rho)
        .match(/-?[\d.]+/g)!
        .map(Number);
    expect(ends(0.5)[3]).toBeLessThan(ends(0.5)[1]);
    expect(ends(-0.5)[3]).toBeGreaterThan(ends(-0.5)[1]);
    expect(ends(0)[3]).toBe(ends(0)[1]);
  });

  it("fills the net bands in proportion to net-to-gross", () => {
    expect(netBands(0.655).filter(Boolean)).toHaveLength(3);
    expect(netBands(0).filter(Boolean)).toHaveLength(0);
    expect(netBands(1).filter(Boolean)).toHaveLength(5);
    expect(netBands(0.45).filter(Boolean)).toHaveLength(2);
  });

  it("sizes the grains so the open pore is the porosity, with the logo's touching grains at 21.5%", () => {
    expect(grainRadius(1 - Math.PI / 4)).toBeCloseTo(22, 6);
    for (const phi of [0.22, 0.25, 0.3, 0.4]) {
      const r = grainRadius(phi);
      expect(1 - (Math.PI * r * r) / (44 * 44)).toBeCloseTo(phi, 6);
    }
    expect(grainRadius(0)).toBeCloseTo(44 / Math.sqrt(Math.PI), 6);
    expect(grainRadius(0.99)).toBe(12);
  });

  it("draws the area as a leaning outline whose tiers close on one crest", () => {
    const crest = [10.4, 5.6];
    const reach = (scale: number) =>
      areaTier(scale)
        .split(" ")
        .map((point) => Math.hypot(...point.split(",").map((v, i) => Number(v) - crest[i])));
    const [outer, middle, inner] = [reach(1), reach(0.62), reach(0.28)];
    expect(outer).toHaveLength(5);
    outer.forEach((d, i) => {
      expect(middle[i]).toBeLessThan(d);
      expect(inner[i]).toBeLessThan(middle[i]);
    });
  });

  it("fills the pore with water to the water saturation", () => {
    expect(waterHeight(0.345)).toBeCloseTo(4.14, 6);
    expect(waterHeight(1.2)).toBe(12);
    expect(waterHeight(undefined)).toBe(6);
  });
});

describe("marks in the inputs panel", () => {
  it("marks the three fractions at their P50, every correlation pair and every distribution option", () => {
    render(<Panel />);
    const marks: [string, string][] = [
      ["area", "area"],
      ["grossThickness", "gross-thickness"],
      ["ntg", "ntg"],
      ["porosity", "porosity"],
      ["sw", "sw"],
      ["boi", "boi"],
    ];
    for (const [key, mark] of marks) expect(document.querySelector(`[data-input=${key}] .card-head svg[data-mark=${mark}]`), key).not.toBeNull();
    expect(document.querySelectorAll(".card-head svg[data-input-mark]")).toHaveLength(6);
    expect(document.querySelector("[data-input=grossThickness] [data-mark=gross-thickness]")!.querySelectorAll("[data-net=true]")).toHaveLength(5);
    const oilTop = Number(document.querySelector("[data-input=boi] [data-oil]")!.getAttribute("data-oil"));
    const gas = [...document.querySelectorAll("[data-input=boi] [data-gas]")];
    expect(gas).toHaveLength(2);
    for (const bubble of gas) expect(Number(bubble.getAttribute("cy")) + Number(bubble.getAttribute("r"))).toBeLessThan(oilTop);
    expect(document.querySelectorAll("[data-input=area] [data-mark=area] [data-tier]")).toHaveLength(3);
    expect(document.querySelector("[data-input=ntg] [data-mark=ntg]")!.querySelectorAll("[data-net=true]")).toHaveLength(3);
    expect(document.querySelectorAll("svg[data-mark=correlation]")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Area distribution: Lognormal" }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.length).toBeGreaterThanOrEqual(6);
    for (const item of items) expect(item.querySelector("svg[data-mark]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Area distribution: Lognormal" }).querySelector("svg[data-mark=lognormal]")).not.toBeNull();
  });

  it("gives oil density its own mark once it is added", () => {
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: "Add oil density" }));
    expect(document.querySelector("[data-input=density] .card-head svg[data-mark=density]")).not.toBeNull();
    expect(document.querySelectorAll(".card-head svg[data-input-mark]")).toHaveLength(7);
  });

  it("colours notes by what they are about", () => {
    render(<Panel />);
    expect(screen.getByText("Above 100,000 runs, results update when you press Run.").closest("[data-tone]")!.getAttribute("data-tone")).toBe("simulation");
    expect(document.querySelector("[data-term=lhs]")!.closest("[data-tone]")!.getAttribute("data-tone")).toBe("simulation");
    const sw = screen.getByText("Oil saturation is calculated as 1 − Sw.").closest("[data-tone]")!;
    expect(sw.getAttribute("data-tone")).toBe("oil");
    expect(sw.querySelector("svg[data-mark=sw]")).not.toBeNull();
    expect(screen.getByText("Held at 1.00 or above: oil cannot expand on its way to surface.").closest("[data-tone]")!.getAttribute("data-tone")).toBe("oil");
  });
});

describe("the sampling note", () => {
  it("explains whichever method is chosen, with that method's mark", () => {
    render(<Panel />);
    const note = () => document.querySelector("[data-sampling-note]")!;
    expect(note().getAttribute("data-sampling-note")).toBe("lhs");
    expect(note().querySelector("[data-term]")!.textContent).toBe(TERMS.lhs.text);
    expect(note().querySelector("svg path")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Monte Carlo" }));
    expect(note().getAttribute("data-sampling-note")).toBe("mc");
    expect(note().querySelector("[data-term]")!.textContent).toBe(TERMS.mc.text);
    expect(note().querySelector("svg path")).toBeNull();
    expect(note().querySelectorAll("svg circle")).toHaveLength(4);
  });
});

describe("toasts", () => {
  it("carry an icon that says how the action went", () => {
    const tones: ToastTone[] = ["good", "info", "warning", "error"];
    for (const tone of tones) {
      render(<Toast message={{ text: `A ${tone} message`, tone }} />);
      const toast = screen.getByRole("status");
      expect(toast.getAttribute("data-tone")).toBe(tone);
      expect(toast.querySelector("svg")).not.toBeNull();
      expect(toast.textContent).toBe(`A ${tone} message`);
      cleanup();
    }
  });
});
