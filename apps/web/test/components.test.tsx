import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { EG556N_CASE, validateCase, type Case } from "@poros/engine";
import { caseReducer, type CaseAction } from "../src/lib/case-state";
import { Explainer } from "../src/components/explainer";
import { InputCard } from "../src/components/input-card";
import { NumberField } from "../src/components/number-field";

afterEach(cleanup);

function Harness({ start = EG556N_CASE }: { start?: Case }) {
  const [c, setC] = useState(start);
  const dispatch = (action: CaseAction) => setC((current) => caseReducer(current, action));
  const validation = validateCase(c);
  const messages = [...validation.errors, ...validation.warnings].filter((m) => m.field.startsWith("inputs.area"));
  return <InputCard k="area" input={c.inputs.area} prepared={validation.prepared?.inputs.area} messages={messages} dispatch={dispatch} />;
}

describe("an input card", () => {
  it("shows the entered values with their exact labels and unit", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "Area" })).toBeTruthy();
    expect((screen.getByLabelText("P90 (low)") as HTMLInputElement).value).toBe("10.61");
    expect((screen.getByLabelText("P50") as HTMLInputElement).value).toBe("14.55");
    expect((screen.getByLabelText("P10 (high)") as HTMLInputElement).value).toBe("19.95");
    expect(screen.getByRole("button", { name: "Area unit: km², square kilometres" })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Area range from P90 10\.6 km² to P10 20\.0 km²/ })).toBeTruthy();
  });

  it("marks a broken entry and says exactly what is wrong", () => {
    render(<Harness />);
    const p10 = screen.getByLabelText("P10 (high)") as HTMLInputElement;
    fireEvent.change(p10, { target: { value: "5" } });
    expect(screen.getByRole("alert").textContent).toBe("Area: P90 (low) must be below P10 (high).");
    expect(screen.getByLabelText("P90 (low)").getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(p10, { target: { value: "" } });
    expect(screen.getByRole("alert").textContent).toBe("Area: Enter a number for P10 (high).");
  });

  it("converts the values when the unit changes", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Area unit: km², square kilometres" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /hectares/ }));
    expect((screen.getByLabelText("P90 (low)") as HTMLInputElement).value).toBe("1061");
    expect(screen.getByRole("button", { name: "Area unit: ha, hectares" })).toBeTruthy();
  });

  it("switches distribution and shows the matching fields", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Area distribution: Lognormal" }));
    const beta = screen.getByRole("menuitemradio", { name: /Beta/ });
    expect(beta.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Triangular/ }));
    expect(screen.getByLabelText("Minimum")).toBeTruthy();
    expect((screen.getByLabelText("Most likely") as HTMLInputElement).value).toBe("14.55");
    expect(screen.getByLabelText("Maximum")).toBeTruthy();
  });
});

describe("a number field", () => {
  it("keeps what is typed, reports the parsed value and tidies on blur", () => {
    const seen: number[] = [];
    function Field() {
      const [value, setValue] = useState(1000);
      return (
        <NumberField
          id="n"
          label="Runs"
          value={value}
          format={(v) => (v === undefined || !Number.isFinite(v) ? "" : v.toLocaleString("en-GB"))}
          onValue={(v) => {
            seen.push(v);
            setValue(v);
          }}
        />
      );
    }
    render(<Field />);
    const input = screen.getByLabelText("Runs") as HTMLInputElement;
    expect(input.value).toBe("1,000");
    fireEvent.change(input, { target: { value: "20000" } });
    expect(input.value).toBe("20000");
    fireEvent.blur(input);
    expect(input.value).toBe("20,000");
    fireEvent.change(input, { target: { value: "2e" } });
    expect(input.value).toBe("2e");
    expect(Number.isNaN(seen[seen.length - 1])).toBe(true);
  });
});

describe("an explainer", () => {
  it("opens its one-liner on click and closes on Escape", () => {
    render(<Explainer term="seed" />);
    const button = screen.getByRole("button", { name: "About the seed" });
    const note = document.getElementById(button.getAttribute("aria-controls")!)!;
    expect(note.hidden).toBe(true);
    expect(note.textContent).toBe("The same seed and inputs always give the same results, so any shared link can be checked.");
    fireEvent.click(button);
    expect(note.hidden).toBe(false);
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(note.hidden).toBe(true);
  });
});
