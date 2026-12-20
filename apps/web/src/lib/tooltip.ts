export type Box = { width: number; height: number };

const GAP = 14;
const RISE = 12;
const CLEARANCE = 8;

/** Places a read-out box beside its point, inside a chart of the given width. A box too wide for either side goes above the point, or below it near the top. */
export function placeTooltip(x: number, y: number, chartWidth: number, box: Box): { left: number; top: number } {
  const right = x + GAP;
  const left = x - GAP - box.width;
  const fitsRight = right + box.width <= chartWidth;
  const fitsLeft = left >= 0;
  const beside = Math.max(0, y - RISE);
  if (fitsRight && (x <= chartWidth * 0.58 || !fitsLeft)) return { left: right, top: beside };
  if (fitsLeft) return { left, top: beside };
  const above = y - CLEARANCE - box.height;
  return {
    left: Math.min(Math.max(0, x - box.width / 2), Math.max(0, chartWidth - box.width)),
    top: above >= 0 ? above : y + CLEARANCE,
  };
}
