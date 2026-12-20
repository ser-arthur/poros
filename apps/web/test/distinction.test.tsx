import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { COURSE_CASE, validateCase, type Case } from "@poros/engine";
import { caseReducer, type CaseAction } from "../src/lib/case-state";
import { CaseBar, presetSummary, type Status } from "../src/components/case-bar";
import { InputCard } from "../src/components/input-card";
import { InputsPanel } from "../src/components/inputs-panel";
import { Notice } from "../src/components/results";

afterEach(cleanup);

function Card({ start = COURSE_CASE }: { start?: Case }) {
  const [c, setC] = useState(start);
  const dispatch = (action: CaseAction) => setC((current) => caseReducer(current, action));
  const validation = validateCase(c);
  const messages = [...validation.errors, ...validation.warnings].filter((m) => m.field.startsWith("inputs.porosity"));
  return <InputCard k="porosity" input={c.inputs.porosity} prepared={validation.prepared?.inputs.porosity} messages={messages} dispatch={dispatch} />;
}

function bar(overrides: Partial<Parameters<typeof CaseBar>[0]> = {}, value: Case = COURSE_CASE, status: Status = { kind: "current" }) {
  const props = {
    value,
    dispatch: vi.fn(),
    status,
    canRun: true,
    onRun: vi.fn(),
    onShare: vi.fn(),
    onSave: vi.fn(),
    onExport: vi.fn(),
    onEditSettings: vi.fn(),
    exporting: false,
    canExportRuns: true,
    onShowErrors: vi.fn(),
    ...overrides,
  };
  render(<CaseBar {...props} />);
  return props;
}

describe("messages inside an input card", () => {
  it("groups every error for the input in one red box and keeps the name for screen readers only", () => {
    render(<Card />);
    fireEvent.change(screen.getByLabelText("P50"), { target: { value: "1.4" } });
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    const lines = alerts[0].querySelectorAll("p");
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of Array.from(lines)) {
      expect(line.querySelector(".visually-hidden")?.textContent).toBe("Porosity: ");
      expect(line.textContent!.startsWith("Porosity: ")).toBe(true);
    }
    expect(alerts[0].className).toContain("message error");
    expect(screen.getByText("The preview returns once the entries are valid.")).toBeTruthy();
  });

  it("shows warnings in one outlined box with the name dropped from view", () => {
    render(<Card start={caseReducer(COURSE_CASE, { type: "distribution", key: "porosity", dist: "normal" })} />);
    fireEvent.change(screen.getByLabelText("P10 (high)"), { target: { value: "0.99" } });
    const box = document.querySelector(".message.warning");
    expect(box).not.toBeNull();
    expect(box!.querySelector("svg")).not.toBeNull();
    expect(box!.querySelector(".visually-hidden")?.textContent).toBe("Porosity: ");
  });
});

describe("the case bar", () => {
  it("shows the preset with its units and output in their own group", () => {
    bar();
    const preset = screen.getByRole("button", { name: "Unit preset: UK km² · m" });
    expect(preset.textContent).toContain("km² · m");
    expect(presetSummary("us")).toBe("acres · ft");
    expect(presetSummary("canada")).toBe("ha · m");
    expect(preset.closest("[data-group=units]")).not.toBeNull();
  });

  it("gathers runs, seed and sampling in one strip that opens the Simulation card", () => {
    const props = bar();
    const strip = screen.getByRole("button", { name: "200,000 runs Seed 3 Latin Hypercube: edit in the Simulation card" });
    expect(strip.textContent).toBe("200,000 runs Seed 3 Latin Hypercube");
    expect(strip.querySelector("[data-sampling=lhs] svg")).not.toBeNull();
    fireEvent.click(strip);
    expect(props.onEditSettings).toHaveBeenCalledTimes(1);
  });

  it("draws the Monte Carlo mark when that method is chosen", () => {
    bar({}, caseReducer(COURSE_CASE, { type: "sampling", value: "mc" }));
    const strip = screen.getByRole("button", { name: /Monte Carlo: edit in the Simulation card/ });
    expect(strip.querySelector("[data-sampling=mc] svg circle")).not.toBeNull();
    expect(strip.querySelector("[data-sampling=mc] svg path")).toBeNull();
  });

  it("keeps Run solid in every state and gives each state its own look", () => {
    const states: [Status, string][] = [
      [{ kind: "current" }, "Up to date"],
      [{ kind: "pending" }, "Edited since the last run"],
      [{ kind: "running" }, "Running 200,000 runs"],
      [{ kind: "invalid", count: 2 }, "2 entries to fix"],
    ];
    for (const [status, text] of states) {
      const props = bar({}, COURSE_CASE, status);
      const run = screen.getByRole("button", { name: "Run" });
      expect(run.className).toContain("cta");
      const shown = document.querySelector(`[data-status=${status.kind}]`)!;
      expect(shown.textContent).toBe(text);
      if (status.kind === "invalid") {
        expect(shown.className).toContain("fix");
        fireEvent.click(shown);
        expect(props.onShowErrors).toHaveBeenCalledTimes(1);
      }
      cleanup();
    }
  });
});

function Panel() {
  const [c, setC] = useState(COURSE_CASE);
  const dispatch = (action: CaseAction) => setC((current) => caseReducer(current, action));
  return <InputsPanel value={c} validation={validateCase(c)} result={null} resultCase={null} dispatch={dispatch} />;
}

describe("previews while one input is broken", () => {
  it("keeps every valid card's preview and shows the waiting line only on the broken card", () => {
    render(<Panel />);
    expect(screen.getAllByRole("img", { name: /range from P90/ })).toHaveLength(6);
    const porosity = document.querySelector("[data-input=porosity]") as HTMLElement;
    fireEvent.change(porosity.querySelectorAll("input")[1], { target: { value: "1.4" } });
    expect(screen.getAllByRole("img", { name: /range from P90/ })).toHaveLength(5);
    expect(screen.getByRole("img", { name: /Area range from P90/ })).toBeTruthy();
    expect(document.querySelectorAll("[data-preview=waiting]")).toHaveLength(1);
    expect(porosity.querySelector("[data-preview=waiting]")).not.toBeNull();
  });
});

describe("the sampling toggle", () => {
  it("puts each method's mark on its option", () => {
    const validation = validateCase(COURSE_CASE);
    render(<InputsPanel value={COURSE_CASE} validation={validation} result={null} resultCase={null} dispatch={vi.fn()} />);
    const lhs = screen.getByRole("radio", { name: "Latin Hypercube" });
    const mc = screen.getByRole("radio", { name: "Monte Carlo" });
    expect(lhs.getAttribute("aria-checked")).toBe("true");
    expect(lhs.className).toContain("method");
    expect(lhs.querySelector("svg path")).not.toBeNull();
    expect(mc.querySelector("svg path")).toBeNull();
    expect(mc.querySelectorAll("svg circle")).toHaveLength(4);
    const note = screen.getByText("Above 100,000 runs, results update when you press Run.").closest("p")!;
    expect(note.className).toContain("message note");
    expect(note.querySelector("svg")).not.toBeNull();
  });
});

describe("the results notices", () => {
  it("offers Run now when the results are out of date", () => {
    const onRun = vi.fn();
    render(<Notice notice={{ tone: "stale", text: "These results are from before your edits." }} onRun={onRun} />);
    fireEvent.click(screen.getByRole("button", { name: "Run now" }));
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-notice=stale]")!.className).toBe("banner no-print");
  });

  it("offers Show entries when the case has errors", () => {
    const onShowErrors = vi.fn();
    render(<Notice notice={{ tone: "invalid", text: "These results belong to the last valid case." }} onShowErrors={onShowErrors} />);
    fireEvent.click(screen.getByRole("button", { name: "Show entries" }));
    expect(onShowErrors).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-notice=invalid]")!.className).toContain("bad");
  });

  it("shows a moving line and no buttons while updating", () => {
    render(<Notice notice={{ tone: "running", text: "Updating results" }} onRun={vi.fn()} />);
    const banner = document.querySelector("[data-notice=running]")!;
    expect(banner.querySelector(".track span")).not.toBeNull();
    expect(banner.querySelectorAll("button")).toHaveLength(0);
  });
});
