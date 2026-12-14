import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { FIRST_ITERATIONS, RERUN_ITERATIONS } from '../config/planner';
import { unmodelledEffects } from '../runCheckedBatch';
import type { Candidate } from '../types/planner/Candidate';
import type { CandidateResult } from '../types/planner/CandidateResult';
import type { FightKind } from '../types/planner/FightKind';
import type { PlanOptions } from '../types/planner/PlanOptions';
import type { Role } from '../types/planner/Role';
import type { Samples } from '../types/planner/Samples';
import type { SlotResult } from '../types/planner/SlotResult';
import { applyCandidate } from './applyCandidate';
import { FIGHTS_BY_ROLE, isBorderline, metricsFor, verdictOf } from './judge';
import { bestOf } from './rank';

type SamplesByFight = Partial<Record<FightKind, Samples>>;

function joined(first: Samples, more: Samples): Samples {
  return {
    dps: [...first.dps, ...more.dps],
    tps: [...first.tps, ...more.tps],
    hps: [...first.hps, ...more.hps],
    deaths: [...first.deaths, ...more.deaths],
    damageTaken: [...first.damageTaken, ...more.damageTaken],
  };
}

/**
 * Simulates a member and each candidate, the same fights for all, and keeps the
 * best per slot. A comparison too close to call is carried on to more iterations.
 */
export async function planSlots(
  profile: CharacterProfile,
  role: Role,
  candidates: readonly Candidate[],
  { executor, iterations = FIRST_ITERATIONS, rerunIterations = RERUN_ITERATIONS }: PlanOptions,
): Promise<SlotResult[]> {
  if (candidates.length === 0) return [];
  const fights = FIGHTS_BY_ROLE[role];
  const run = async (candidate: Candidate | null, from: number, to: number): Promise<SamplesByFight> => {
    const results = await Promise.all(fights.map((fight) => executor.run({ profile, candidate, fight, from, to })));
    return Object.fromEntries(fights.map((fight, i) => [fight, results[i].samples]));
  };
  const extend = (first: SamplesByFight, more: SamplesByFight): SamplesByFight =>
    Object.fromEntries(fights.map((fight) => [fight, joined(first[fight]!, more[fight]!)]));

  const baseline = run(null, 0, iterations);
  let longBaseline: Promise<SamplesByFight> | undefined;
  const rerunBaseline = () =>
    (longBaseline ??= (async () => extend(await baseline, await run(null, iterations, rerunIterations)))());

  const judge = async (candidate: Candidate): Promise<CandidateResult> => {
    let samples = await run(candidate, 0, iterations);
    let metrics = metricsFor(role, await baseline, samples);
    let ran = iterations;
    if (rerunIterations > iterations && isBorderline(role, metrics)) {
      const [more, base] = await Promise.all([run(candidate, iterations, rerunIterations), rerunBaseline()]);
      samples = extend(samples, more);
      metrics = metricsFor(role, base, samples);
      ran = rerunIterations;
    }
    const applied = applyCandidate(profile, candidate);
    const changed = (worn: CharacterProfile) =>
      unmodelledEffects(worn).filter((effect) => (applied.changedSlots as readonly string[]).includes(effect.slot));
    return {
      candidate,
      verdict: verdictOf(metrics),
      iterations: ran,
      metrics,
      notCounted: { gained: changed(applied.profile), lost: changed(profile), assumptions: applied.assumptions },
    };
  };

  const results = await Promise.all(candidates.map(judge));
  const slots = [...new Set(candidates.map((candidate) => candidate.slot))].sort();
  return slots.map((slot) => {
    const inSlot = results.filter((result) => result.candidate.slot === slot);
    return { slot, tried: inSlot.length, kept: bestOf(inSlot) };
  });
}
