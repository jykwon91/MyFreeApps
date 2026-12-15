import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { FIRST_ITERATIONS, RERUN_ITERATIONS } from '../config/planner';
import { assumedEffects, unmodelledEffects } from '../effects/wornEffectsOf';
import { rolledItemsIn } from '../items/rolledItems';
import type { Candidate } from '../types/planner/Candidate';
import type { CandidateResult } from '../types/planner/CandidateResult';
import type { FightKind } from '../types/planner/FightKind';
import type { Focus } from '../types/planner/Focus';
import type { NotCounted } from '../types/planner/NotCounted';
import type { PlanOptions } from '../types/planner/PlanOptions';
import type { Role } from '../types/planner/Role';
import type { Samples } from '../types/planner/Samples';
import type { SimJob } from '../types/planner/SimJob';
import type { SlotResult } from '../types/planner/SlotResult';
import { applyCandidate } from './applyCandidate';
import { notCountedChange } from './notCountedChange';
import { fightsFor, isBorderline, metricsFor, verdictOf } from './judge';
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

/** What a candidate's numbers leave out; no simulating needed. */
export function notCountedFor(profile: CharacterProfile, candidate: Candidate): NotCounted {
  const applied = applyCandidate(profile, candidate);
  return {
    ...notCountedChange(unmodelledEffects(profile), unmodelledEffects(applied.profile), applied.changedSlots),
    assumptions: applied.assumptions,
    assumed: notCountedChange(assumedEffects(profile), assumedEffects(applied.profile), applied.changedSlots),
  };
}

/** The first iterations of each of the role's fights for a focus: what every verdict starts from. */
export function firstJobs(
  profile: CharacterProfile,
  role: Role,
  candidate: Candidate | null,
  iterations: number,
  focus: Focus = 'pve',
): SimJob[] {
  const rolledItems = rolledItemsIn(profile.equipment);
  return fightsFor(role, focus).map((fight) => ({ profile, rolledItems, candidate, fight, from: 0, to: iterations }));
}

/**
 * Judges candidates against one member, the same fights for all. A comparison too
 * close to call is carried on to more iterations. Nothing runs until asked for.
 */
export function memberJudge(
  profile: CharacterProfile,
  role: Role,
  { executor, iterations = FIRST_ITERATIONS, rerunIterations = RERUN_ITERATIONS }: PlanOptions,
  focus: Focus = 'pve',
) {
  const fights = fightsFor(role, focus);
  const rolledItems = rolledItemsIn(profile.equipment);
  const run = async (candidate: Candidate | null, from: number, to: number): Promise<SamplesByFight> => {
    const results = await Promise.all(fights.map((fight) => executor.run({ profile, rolledItems, candidate, fight, from, to })));
    return Object.fromEntries(fights.map((fight, i) => [fight, results[i].samples]));
  };
  const extend = (first: SamplesByFight, more: SamplesByFight): SamplesByFight =>
    Object.fromEntries(fights.map((fight) => [fight, joined(first[fight]!, more[fight]!)]));

  let firstBaseline: Promise<SamplesByFight> | undefined;
  const baseline = () => (firstBaseline ??= run(null, 0, iterations));
  let longBaseline: Promise<SamplesByFight> | undefined;
  const rerunBaseline = () =>
    (longBaseline ??= (async () => extend(await baseline(), await run(null, iterations, rerunIterations)))());

  const judge = async (candidate: Candidate): Promise<CandidateResult> => {
    let samples = await run(candidate, 0, iterations);
    let metrics = metricsFor(role, await baseline(), samples, focus);
    let ran = iterations;
    if (rerunIterations > iterations && isBorderline(metrics)) {
      const [more, base] = await Promise.all([run(candidate, iterations, rerunIterations), rerunBaseline()]);
      samples = extend(samples, more);
      metrics = metricsFor(role, base, samples, focus);
      ran = rerunIterations;
    }
    return {
      candidate,
      verdict: verdictOf(metrics),
      iterations: ran,
      metrics,
      notCounted: notCountedFor(profile, candidate),
    };
  };
  return { baseline, judge };
}

/** Simulates a member and each candidate, and keeps the best per slot. */
export async function planSlots(
  profile: CharacterProfile,
  role: Role,
  candidates: readonly Candidate[],
  options: PlanOptions,
  focus: Focus = 'pve',
): Promise<SlotResult[]> {
  if (candidates.length === 0) return [];
  const { judge } = memberJudge(profile, role, options, focus);
  const results = await Promise.all(candidates.map(judge));
  const slots = [...new Set(candidates.map((candidate) => candidate.slot))].sort();
  return slots.map((slot) => {
    const inSlot = results.filter((result) => result.candidate.slot === slot);
    return { slot, tried: inSlot.length, kept: bestOf(inSlot) };
  });
}
