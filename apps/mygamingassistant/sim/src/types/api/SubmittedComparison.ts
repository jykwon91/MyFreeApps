import type { Outcome } from '../planner/Outcome';

export interface SubmittedComparison {
  readonly measure: string;
  readonly baseline: number;
  readonly candidate: number;
  readonly delta: number;
  readonly delta_low: number;
  readonly delta_high: number;
  readonly gain: number | null;
  readonly gain_low: number | null;
  readonly gain_high: number | null;
  readonly outcome: Outcome;
}
