/**
 * A paired comparison: iteration `i` of both arrays is the same fight, so the
 * spread is that of the differences, not of the fights.
 */
import { CONFIDENCE_Z, MIN_RELATIVE_GAIN } from '../config/planner';
import type { Comparison } from '../types/planner/Comparison';
import type { Outcome } from '../types/planner/Outcome';

type Interval = readonly [number, number];

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function interval(differences: readonly number[], centre: number): Interval {
  const squares = differences.reduce((sum, value) => sum + (value - centre) ** 2, 0);
  const half = CONFIDENCE_Z * Math.sqrt(squares / (differences.length - 1) / differences.length);
  return [centre - half, centre + half];
}

/** `higherIsBetter` false for deaths and damage taken. */
export function compare(baseline: readonly number[], candidate: readonly number[], higherIsBetter: boolean): Comparison {
  if (baseline.length !== candidate.length || baseline.length < 2) {
    throw new Error(`can't pair ${baseline.length} iterations with ${candidate.length}`);
  }
  const differences = candidate.map((value, i) => value - baseline[i]);
  const delta = mean(differences);
  const deltaInterval = interval(differences, delta);
  const base = mean(baseline);
  const shared = { baseline: base, candidate: mean(candidate), delta, deltaInterval };

  // Signed so that positive is better.
  const sign = higherIsBetter ? 1 : -1;
  const low = Math.min(sign * deltaInterval[0], sign * deltaInterval[1]);
  const high = Math.max(sign * deltaInterval[0], sign * deltaInterval[1]);

  if (base === 0) {
    // No share of nothing: any certain difference counts.
    const outcome: Outcome = low > 0 ? 'better' : high < 0 ? 'worse' : 'same';
    return { ...shared, gain: null, gainInterval: null, outcome, borderline: false };
  }
  const scale = Math.abs(base);
  const gain = (sign * delta) / scale;
  const gainInterval: Interval = [low / scale, high / scale];
  let outcome: Outcome = 'same';
  if (low > 0 && gain >= MIN_RELATIVE_GAIN) outcome = 'better';
  else if (high < 0 && gain <= -MIN_RELATIVE_GAIN) outcome = 'worse';
  const straddles = (threshold: number) => gainInterval[0] < threshold && threshold < gainInterval[1];
  const borderline = straddles(MIN_RELATIVE_GAIN) || straddles(-MIN_RELATIVE_GAIN);
  return { ...shared, gain, gainInterval, outcome, borderline };
}
