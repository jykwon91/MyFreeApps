import { KEPT_PER_SLOT } from '../config/planner';
import type { CandidateResult } from '../types/planner/CandidateResult';
import type { VerdictKind } from '../types/planner/VerdictKind';

const ORDER: Readonly<Record<VerdictKind, number>> = { upgrade: 0, trade_off: 1, not_upgrade: 2 };

/** The judged gains added with equal weight; a metric with no baseline to compare to adds nothing. */
const score = (result: CandidateResult) => result.metrics.reduce((sum, metric) => sum + (metric.gain ?? 0), 0);

const identity = ({ candidate }: CandidateResult) =>
  `${candidate.kind}:${candidate.kind === 'item' ? candidate.itemId : candidate.enchantId}`;

/** Best first: upgrades, then trade-offs, then the rest, each by total gain. */
export function rankResults(results: readonly CandidateResult[]): CandidateResult[] {
  return [...results].sort(
    (a, b) => ORDER[a.verdict] - ORDER[b.verdict] || score(b) - score(a) || identity(a).localeCompare(identity(b)),
  );
}

export const bestOf = (results: readonly CandidateResult[]) => rankResults(results).slice(0, KEPT_PER_SLOT);
