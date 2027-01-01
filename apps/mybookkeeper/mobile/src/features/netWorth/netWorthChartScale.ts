const NICE_MULTIPLES = [1, 2, 2.5, 5, 10] as const;
const DECIMALS = 10;

export interface ValueAxis {
  low: number;
  high: number;
  ticks: number[];
}

export interface ChartPoint {
  x: number;
  y: number;
}

function tidy(value: number): number {
  return Number(value.toFixed(DECIMALS));
}

/**
 * Round-number gridlines around `values`, below zero too. The axis follows the data (as the web chart does) rather than starting at zero,
 * and a flat line still gets a range to sit in.
 */
export function valueAxis(values: readonly number[], gaps: number): ValueAxis {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = min === max ? Math.max(Math.abs(min) * 0.1, 1) : 0;
  const rawStep = (max - min + 2 * pad) / gaps;
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = tidy((NICE_MULTIPLES.find((multiple) => multiple * power >= rawStep) ?? 10) * power);
  const low = tidy(Math.floor(tidy((min - pad) / step)) * step);
  const high = tidy(Math.ceil(tidy((max + pad) / step)) * step);
  const ticks: number[] = [];
  for (let tick = low; tick <= high + step / 2; tick = tidy(tick + step)) ticks.push(tick);
  return { low, high, ticks };
}

/** Each value as a point in a `width` x `height` box: the first at the left edge, the last at the right, `axis.high` at the top. */
export function chartPoints(values: readonly number[], axis: ValueAxis, width: number, height: number): ChartPoint[] {
  const span = axis.high - axis.low;
  const lastIndex = Math.max(values.length - 1, 1);
  return values.map((value, index) => ({
    x: (index / lastIndex) * width,
    y: height - ((value - axis.low) / span) * height,
  }));
}

export function linePath(points: readonly ChartPoint[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
}

/** The line closed down to the bottom edge, to fill under it. */
export function areaPath(points: readonly ChartPoint[], height: number): string {
  if (points.length === 0) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)} L${last.x.toFixed(1)} ${height} L${first.x.toFixed(1)} ${height} Z`;
}
