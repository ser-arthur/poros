import { describe, expect, it } from "vitest";
import { placeTooltip } from "../src/lib/tooltip";

const box = { width: 200, height: 50 };

describe("the read-out box", () => {
  it("sits to the right of its point, and to the left past the middle of a wide chart", () => {
    expect(placeTooltip(100, 80, 600, box)).toEqual({ left: 114, top: 68 });
    expect(placeTooltip(500, 80, 600, box)).toEqual({ left: 286, top: 68 });
    expect(placeTooltip(100, 4, 600, box).top).toBe(0);
  });

  it("takes whichever side has room on a narrow chart", () => {
    expect(placeTooltip(80, 80, 300, box)).toEqual({ left: 94, top: 68 });
    expect(placeTooltip(230, 80, 300, box)).toEqual({ left: 16, top: 68 });
  });

  it("goes above its point when neither side has room, and below it near the top", () => {
    expect(placeTooltip(150, 120, 300, box)).toEqual({ left: 50, top: 62 });
    expect(placeTooltip(150, 20, 300, box)).toEqual({ left: 50, top: 28 });
  });

  it("never leaves the chart, at any point and any phone width", () => {
    let placed = 0;
    for (const chart of [240, 280, 320, 360, 400]) {
      for (const width of [90, 180, 240]) {
        for (let x = 0; x <= chart; x += 5) {
          const { left } = placeTooltip(x, 100, chart, { width, height: 40 });
          expect(left).toBeGreaterThanOrEqual(0);
          expect(left + width).toBeLessThanOrEqual(chart);
          placed++;
        }
      }
    }
    expect(placed).toBe(975);
  });
});
