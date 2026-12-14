import type { Outcome } from './Outcome';

/** A candidate against the baseline on one sample, iteration by iteration. */
export interface Comparison {
  readonly baseline: number;
  readonly candidate: number;
  /** candidate - baseline, with its 95% interval. */
  readonly delta: number;
  readonly deltaInterval: readonly [number, number];
  /** Share of the baseline, positive when the candidate is better. null when the baseline is 0. */
  readonly gain: number | null;
  readonly gainInterval: readonly [number, number] | null;
  readonly outcome: Outcome;
  /** More iterations could change `outcome`. */
  readonly borderline: boolean;
}
