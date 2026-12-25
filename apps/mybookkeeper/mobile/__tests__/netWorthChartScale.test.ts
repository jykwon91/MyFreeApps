import { netWorthChartRows } from "@mybookkeeper/api-client/utils/netWorthChartRows";
import { netWorthAxisDays } from "../src/features/netWorth/netWorthAxisDays";
import { areaPath, chartPoints, linePath, valueAxis } from "../src/features/netWorth/netWorthChartScale";
import { netWorthHistorySummary } from "../src/features/netWorth/netWorthHistorySummary";

describe("valueAxis", () => {
  it("puts round gridlines around the data, away from zero when the data is", () => {
    const axis = valueAxis([100_000, 100_400, 101_000], 4);
    expect(axis.low).toBeLessThanOrEqual(100_000);
    expect(axis.high).toBeGreaterThanOrEqual(101_000);
    expect(axis.ticks[0]).toBe(axis.low);
    expect(axis.ticks[axis.ticks.length - 1]).toBe(axis.high);
    const steps = axis.ticks.slice(1).map((tick, index) => tick - axis.ticks[index]);
    expect(new Set(steps).size).toBe(1);
    expect([1, 2, 2.5, 5].some((multiple) => Math.log10(steps[0] / multiple) % 1 === 0)).toBe(true);
  });

  it("reaches below zero for a negative net worth and keeps zero on a gridline when it crosses", () => {
    const axis = valueAxis([-2_000, 500, 1_000], 4);
    expect(axis.low).toBeLessThanOrEqual(-2_000);
    expect(axis.ticks).toContain(0);
  });

  it("gives a flat line a range to sit in", () => {
    const axis = valueAxis([5_000, 5_000, 5_000], 4);
    expect(axis.high).toBeGreaterThan(axis.low);
    expect(axis.low).toBeLessThan(5_000);
    expect(axis.high).toBeGreaterThan(5_000);
  });

  it("gives a flat line at zero a range too", () => {
    const axis = valueAxis([0, 0], 4);
    expect(axis.high).toBeGreaterThan(axis.low);
  });

  it("does not drift on cents-sized steps", () => {
    const axis = valueAxis([0.1, 0.3], 4);
    for (const tick of axis.ticks) expect(Number(tick.toFixed(10))).toBe(tick);
  });
});

describe("chartPoints", () => {
  it("runs the first value to the left edge, the last to the right, and the top of the axis to the top", () => {
    const axis = { low: 0, high: 100, ticks: [0, 100] };
    expect(chartPoints([0, 50, 100], axis, 200, 80)).toEqual([{ x: 0, y: 80 }, { x: 100, y: 40 }, { x: 200, y: 0 }]);
  });

  it("draws a closed area under the line and a bare line over it", () => {
    const points = [{ x: 0, y: 10 }, { x: 20, y: 5 }];
    expect(linePath(points)).toBe("M0.0 10.0 L20.0 5.0");
    expect(areaPath(points, 30)).toBe("M0.0 10.0 L20.0 5.0 L20.0 30 L0.0 30 Z");
    expect(areaPath([], 30)).toBe("");
  });
});

describe("netWorthHistorySummary", () => {
  const point = (day: string, net_cents: number) => ({ day, net_cents, assets_cents: 0, liabilities_cents: 0 });

  it("is null with nothing to summarise", () => {
    expect(netWorthHistorySummary([])).toBeNull();
  });

  it("picks the first, last, lowest and highest points themselves, the earliest of equals", () => {
    const summary = netWorthHistorySummary([point("a", 5), point("b", -3), point("c", 9), point("d", -3), point("e", 9), point("f", 7)]);
    expect(summary?.start.day).toBe("a");
    expect(summary?.latest.day).toBe("f");
    expect(summary?.lowest.day).toBe("b");
    expect(summary?.highest.day).toBe("c");
  });

  it("is the one point for every pick when there is one", () => {
    const only = point("a", 5);
    expect(netWorthHistorySummary([only])).toEqual({ start: only, latest: only, lowest: only, highest: only });
  });
});

describe("netWorthAxisDays", () => {
  const point = (day: string) => ({ day, assets_cents: 0, liabilities_cents: 0, net_cents: 0 });

  it("labels the ends without a year inside one year", () => {
    expect(netWorthAxisDays(netWorthChartRows([point("2026-03-05"), point("2026-12-20")]))).toEqual({ first: "Mar 5", last: "Dec 20" });
  });

  it("adds the year to both ends when the range crosses a year, even by a day", () => {
    expect(netWorthAxisDays(netWorthChartRows([point("2025-12-31"), point("2026-01-01")]))).toEqual({ first: "Dec 31, 2025", last: "Jan 1, 2026" });
  });

  it("has nothing to say for no rows", () => {
    expect(netWorthAxisDays([])).toEqual({ first: "", last: "" });
  });
});
