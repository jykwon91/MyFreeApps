import type { Candidate } from './Candidate';
import type { Metric } from './Metric';
import type { NotCounted } from './NotCounted';
import type { VerdictKind } from './VerdictKind';

export interface CandidateResult {
  readonly candidate: Candidate;
  readonly verdict: VerdictKind;
  readonly iterations: number;
  readonly metrics: readonly Metric[];
  readonly notCounted: NotCounted;
}
