import { planLabels, yAxisWidth } from "../utils/chartTextFit";

const FONT_SIZE = 12;
const SCREEN_WIDTHS = [320, 360, 375, 393];
const TEXT_SCALES = [1, 2, 3.571];
const BAR_COUNTS = [1, 2, 6, 11, 12, 24];
// The page and the card around the chart take this much off the screen's width.
const CHROME = 66;

function months(count: number, label: (index: number) => string): string[] {
  return Array.from({ length: count }, (_, index) => label(index));
}

const SHORT = (index: number) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][index % 12];
const WITH_YEAR = (index: number) => `${SHORT(index)} ${25 + Math.floor(index / 12)}`;

function plan(count: number, label: (index: number) => string, screenWidth: number, scale: number) {
  const plotWidth = screenWidth - CHROME - yAxisWidth("$15k", FONT_SIZE, scale);
  return planLabels(months(count, label), plotWidth / count, FONT_SIZE, scale);
}

describe("planLabels", () => {
  it("shows every label at its own width when each fits its slot", () => {
    const result = plan(6, SHORT, 390, 1);
    expect(result.isThinned).toBe(false);
    expect([...result.slots.entries()]).toEqual([0, 1, 2, 3, 4, 5].map((index) => [index, 1]));
  });

  it("keeps the newest months' labels, and leaves the oldest bare, for 24 bars of year labels at 360 wide", () => {
    const result = plan(24, WITH_YEAR, 360, 1);
    expect(result.isThinned).toBe(true);
    expect(result.slots.has(23)).toBe(true);
    expect(result.slots.has(0)).toBe(false);
  });

  it("still labels the last bar when no label fits before the bars begin", () => {
    const result = plan(1, WITH_YEAR, 320, 3.571);
    expect([...result.slots.keys()]).toEqual([0]);
  });

  it("labels the last of 24 bars even when a label needs more slots than there are bars", () => {
    const result = plan(24, WITH_YEAR, 320, 3.571);
    expect(result.slots.has(23)).toBe(true);
    expect(result.slots.size).toBeGreaterThan(0);
  });

  it("labels the newest of 12 bars of month names at the largest text on the narrowest screen", () => {
    const result = plan(12, SHORT, 320, 3.571);
    expect(result.slots.has(11)).toBe(true);
  });

  describe.each(SCREEN_WIDTHS)("at %s wide", (screenWidth) => {
    describe.each(TEXT_SCALES)("at text scale %s", (scale) => {
      describe.each([SHORT, WITH_YEAR])("with %p labels", (label) => {
        it.each(BAR_COUNTS)("with %s bars: the last always has a label, no two overlap, and only the oldest go bare", (count) => {
          const { slots } = plan(count, label, screenWidth, scale);
          const shown = [...slots.keys()].sort((a, b) => a - b);
          expect(slots.has(count - 1)).toBe(true);
          shown.slice(1).forEach((index, at) => {
            expect(index - shown[at]).toBeGreaterThanOrEqual(slots.get(index) ?? 0);
          });
          // Every bar newer than the oldest label sits under one of the labels' slots.
          const covered = new Set(shown.flatMap((index) => Array.from({ length: slots.get(index) ?? 0 }, (_, back) => index - back)));
          for (let index = shown[0]; index < count; index += 1) expect(covered.has(index)).toBe(true);
          // No label reaches back past the first bar.
          shown.forEach((index) => expect(index + 1).toBeGreaterThanOrEqual(slots.get(index) ?? 0));
        });
      });
    });
  });
});
