import type { Metric } from '../planner/Metric';
import type { Outcome } from '../planner/Outcome';
import type { VerdictKind } from '../planner/VerdictKind';
import type { SubmittedComparison } from './SubmittedComparison';

export interface SubmittedOutcome {
  readonly verdict: VerdictKind;
  readonly iterations: number;
  readonly metrics: readonly {
    readonly id: Metric['id'];
    readonly outcome: Outcome;
    readonly gain: number | null;
    readonly comparisons: readonly SubmittedComparison[];
  }[];
}
