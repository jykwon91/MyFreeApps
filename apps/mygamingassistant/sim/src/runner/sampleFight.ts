/**
 * Per-iteration figures for a range of iterations.
 *
 * The same loop as the engine's `sampleIterations` (which matches `runProfileBatch`
 * and `runHealerBatch` to the decimal), plus damage taken per iteration, which
 * neither of those reports. A test holds it to both.
 */
import { Simulation, deriveSeed, toSeconds } from '../../vendor/simforever/src/engine';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { HEALER_ID, healerEncounter } from '../../vendor/simforever/src/simulator/healerEncounter';
import { trainingDummyEncounter } from '../../vendor/simforever/src/simulator/trainingDummyEncounter';
import type { FightKind } from '../types/planner/FightKind';
import type { Samples } from '../types/planner/Samples';
import { FightTotals } from './FightTotals';

export function sampleFight(profile: CharacterProfile, fight: FightKind, from: number, to: number): Samples {
  const seed = profile.simulation.seed;
  const config = fight === 'target' ? trainingDummyEncounter(profile, seed) : healerEncounter(profile, fight, seed);
  const dps: number[] = [];
  const tps: number[] = [];
  const hps: number[] = [];
  const deaths: number[] = [];
  const damageTaken: number[] = [];

  for (let index = from; index < to; index++) {
    const totals = new FightTotals();
    const run = new Simulation({ ...config, seed: deriveSeed(seed, index) }, totals).run();
    const friendly = run.actors.filter((actor) => actor.faction === 'friendly').map((actor) => actor.id);
    // In a healer fight the tank comes first, so the player is named.
    const player = fight === 'target' ? friendly[0] : HEALER_ID;
    const seconds = Math.max(toSeconds(run.inCombatMs), 0.001);
    dps.push(totals.totalForAny(fight === 'target' ? friendly : [player]) / seconds);
    tps.push(totals.threatFor(player) / seconds);
    hps.push(totals.healingFor(player) / seconds);
    deaths.push(totals.deathsFor(player));
    damageTaken.push(totals.damageTakenBy(player));
  }
  return { dps, tps, hps, deaths, damageTaken };
}
