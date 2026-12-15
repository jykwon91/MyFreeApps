/** Planner results in the shape POST /wow/sim-export/results takes. */
import type { FightMetrics } from '../../types/api/FightMetrics';
import type { SubmittedOutcome } from '../../types/api/SubmittedOutcome';
import type { Candidate } from '../../types/planner/Candidate';
import type { CandidateResult } from '../../types/planner/CandidateResult';
import type { FightKind } from '../../types/planner/FightKind';
import type { Samples } from '../../types/planner/Samples';

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** `resistance`: the member's worn resistance in each resistance fight. */
export const fightMetrics = (
  samples: Readonly<Partial<Record<FightKind, Samples>>>,
  resistance: ReadonlyMap<FightKind, number> = new Map(),
): FightMetrics[] =>
  (Object.entries(samples) as [FightKind, Samples][]).map(([fight, s]) => ({
    fight,
    dps: mean(s.dps),
    tps: mean(s.tps),
    hps: mean(s.hps),
    deaths: mean(s.deaths),
    damage_taken: mean(s.damageTaken),
    resistance: resistance.get(fight) ?? null,
  }));

export const candidateId = (candidate: Candidate): number =>
  candidate.kind === 'item' ? candidate.itemId : candidate.enchantId;

export const submittedOutcome = ({ verdict, iterations, metrics }: CandidateResult): SubmittedOutcome => ({
  verdict,
  iterations,
  metrics: metrics.map(({ id, outcome, gain, comparisons }) => ({
    id,
    outcome,
    gain,
    comparisons: Object.entries(comparisons).map(([measure, c]) => ({
      measure,
      baseline: c.baseline,
      candidate: c.candidate,
      delta: c.delta,
      delta_low: c.deltaInterval[0],
      delta_high: c.deltaInterval[1],
      gain: c.gain,
      gain_low: c.gainInterval?.[0] ?? null,
      gain_high: c.gainInterval?.[1] ?? null,
      outcome: c.outcome,
    })),
  })),
});
