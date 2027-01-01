import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";
import { hatchStripes } from "../src/features/calendar/hatchStripes";

const SIZE = 12;

describe("hatchStripes", () => {
  it('draws "\\" stripes like the website: x - y is the same along each one', () => {
    for (const { x1, y1, x2, y2 } of hatchStripes(SIZE)) {
      expect(x2 - x1).toBeCloseTo(y2 - y1);
      expect(x2).toBeGreaterThan(x1);
    }
  });

  it("matches the website's stripe positions on the 12 point swatch: two, the second cut by the top-right corner", () => {
    const offsets = hatchStripes(SIZE).map(({ x1, y1 }) => x1 - y1);
    expect(offsets.map((o) => Number(o.toFixed(2)))).toEqual([-3.51, 7.8]);
  });

  it("spaces stripes by the gradient's period", () => {
    const [a, b] = hatchStripes(SIZE).map(({ x1, y1 }) => x1 - y1) as [number, number];
    expect(b - a).toBeCloseTo(2 * CALENDAR_HATCH.stripePx * Math.SQRT2);
  });

  it("runs every stripe past the square on both ends, so clipping leaves no nick", () => {
    for (const { x1, y1, x2, y2 } of hatchStripes(SIZE)) {
      expect(Math.min(x1, y1)).toBeLessThan(-CALENDAR_HATCH.stripePx);
      expect(Math.max(x2, y2)).toBeGreaterThan(SIZE + CALENDAR_HATCH.stripePx);
    }
  });
});
