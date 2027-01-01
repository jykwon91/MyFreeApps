import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";

export interface HatchStripe {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The stripes of the website's `repeating-linear-gradient(45deg, transparent 0 N, stripe N 2N)` on a square of
 * `size`: "\" lines, the gradient starting at the bottom-left corner, so a point (x, y) sits `(x - y + size) / sqrt(2)`
 * along it and is striped when that falls in the second half of a 2N period. Each line is `x - y = c`, drawn well past
 * the square so the clip leaves no butt-cap nicks at its edges.
 */
export function hatchStripes(size: number): HatchStripe[] {
  const { stripePx } = CALENDAR_HATCH;
  const period = 2 * stripePx;
  const stripes: HatchStripe[] = [];
  for (let center = 1.5 * stripePx - period; center * Math.SQRT2 - size - stripePx * Math.SQRT2 < size; center += period) {
    const c = center * Math.SQRT2 - size;
    if (c + stripePx * Math.SQRT2 / 2 <= -size) continue;
    stripes.push({ x1: c - size, y1: -size, x2: c + 2 * size, y2: 2 * size });
  }
  return stripes;
}
