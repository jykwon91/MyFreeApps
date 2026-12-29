import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";
import { hatchStripes } from "../src/features/calendar/hatchStripes";

describe("hatchStripes", () => {
  it("lays 45 degree stripes, one per period across the square, every one crossing it", () => {
    const size = 12;
    const stripes = hatchStripes(size);
    expect(stripes.length).toBeGreaterThan(1);
    for (const { x1, y1, x2, y2 } of stripes) {
      expect(y1 - y2).toBe(size);
      expect(x2 - x1).toBeCloseTo(size);
      expect(x2).toBeGreaterThan(0);
      expect(x1).toBeLessThan(size);
    }
    const gap = stripes[1]!.x1 - stripes[0]!.x1;
    expect(gap).toBeCloseTo(2 * CALENDAR_HATCH.stripePx * Math.SQRT2);
  });
});
