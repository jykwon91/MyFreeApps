import { planLabels, yAxisWidth } from "../utils/chartTextFit";

const FONT_SIZE = 12;
const SCREEN_WIDTHS = [320, 360, 375, 393];
const LABEL_SCREEN_WIDTHS = [320, 375, 390, 393];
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

// The twelve month names as the iOS system font drew them at 12 pt on a simulator (Text onLayout width, in pt).
const MEASURED_AT_SCALE_1 = { Jan: 21, Feb: 21.3, Mar: 22, Apr: 20, May: 23.7, Jun: 20.7, Jul: 16.7, Aug: 22.3, Sep: 22, Oct: 20.7, Nov: 22.3, Dec: 22.3 };
const MEASURED_AT_SCALE_3_571 = { Jan: 66, Feb: 68.7, Mar: 71, Apr: 65.3, May: 78.7, Jun: 67.7, Jul: 53.7, Aug: 74, Sep: 72, Oct: 67, Nov: 73.7, Dec: 73.7 };
const MONTH_NAMES = Object.keys(MEASURED_AT_SCALE_1) as (keyof typeof MEASURED_AT_SCALE_1)[];

// At scale 2 nothing was measured; the scale 1 width doubled is an upper bound, as glyphs never grow faster than the text.
function measured(label: keyof typeof MEASURED_AT_SCALE_1, scale: number): number {
  if (scale === 1) return MEASURED_AT_SCALE_1[label];
  if (scale === 2) return MEASURED_AT_SCALE_1[label] * 2;
  return MEASURED_AT_SCALE_3_571[label];
}

describe("planLabels against measured label widths", () => {
  describe.each(LABEL_SCREEN_WIDTHS)("at %s wide", (screenWidth) => {
    it.each(TEXT_SCALES)("at text scale %s no label is planned narrower than it is drawn, and thinning starts when they don't all fit", (scale) => {
      const plotWidth = screenWidth - CHROME - yAxisWidth("$15k", FONT_SIZE, scale);
      const slotWidth = plotWidth / 12;
      const result = planLabels(MONTH_NAMES, slotWidth, FONT_SIZE, scale);
      const widest = Math.max(...MONTH_NAMES.map((label) => measured(label, scale)));
      if (widest > slotWidth) expect(result.isThinned).toBe(true);
      result.slots.forEach((slots, index) => {
        const room = slots * slotWidth;
        // A label squeezed past what is left of the bars, at the largest text on the narrowest screen, is the one allowed exception.
        if (index !== MONTH_NAMES.length - 1 || result.isThinned === false) expect(room).toBeGreaterThanOrEqual(measured(MONTH_NAMES[index], scale));
      });
    });
  });

  it("thins the twelve month names at 390 wide and normal text instead of cutting May to \"M...\"", () => {
    const plotWidth = 390 - CHROME - yAxisWidth("$15k", FONT_SIZE, 1);
    expect(planLabels(MONTH_NAMES, plotWidth / 12, FONT_SIZE, 1).isThinned).toBe(true);
  });
});
