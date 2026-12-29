import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";

export interface HatchStripe {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The 45 degree stripes that cover a square of `size`, as the website's repeating gradient lays them (a stripe, then a gap as wide, both `stripePx` across). */
export function hatchStripes(size: number): HatchStripe[] {
  const stripes: HatchStripe[] = [];
  const period = 2 * CALENDAR_HATCH.stripePx * Math.SQRT2;
  const first = CALENDAR_HATCH.stripePx * Math.SQRT2 * 1.5;
  for (let offset = first - size; offset < size; offset += period) {
    stripes.push({ x1: offset, y1: size, x2: offset + size, y2: 0 });
  }
  return stripes;
}
