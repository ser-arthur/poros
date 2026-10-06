import { describe, expect, it } from "vitest";
import { TERMS, TERM_IDS } from "../src/lib/explainers";

describe("the learning layer", () => {
  it("holds the fourteen one-liners from the decision log, word for word", () => {
    expect(TERM_IDS).toHaveLength(14);
    expect(TERMS.mc.text).toBe("Draws every input independently at random; simple and unbiased, but it needs more runs to settle than Latin Hypercube.");
    expect(TERMS.lhs.text).toBe("Splits each input's range into equal-probability slices and samples every slice once, so results settle in fewer runs.");
    expect(TERMS.percentiles.text).toBe("P90 is the low case: a 90% chance the true volume is at least this large.");
    expect(TERMS.limits.text).toBe("Fractions stay between 0 and 1 and Boi stays at or above 1.0, whatever distribution you choose.");
    expect(TERMS.convergence.text).toBe("Shows the percentiles settling as runs accumulate; flat lines mean enough runs.");
  });

  it("gives every term a label and a full sentence, with no em dashes", () => {
    for (const id of TERM_IDS) {
      expect(TERMS[id].label.startsWith("About ")).toBe(true);
      expect(TERMS[id].text).toMatch(/^[A-Z].*\.$/);
      expect(TERMS[id].text).not.toContain(String.fromCharCode(0x2014));
    }
  });
});
