import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { runHealerBatch, runProfileBatch } from '../../vendor/simforever/src/simulator';
import type { Role } from '../types/planner/Role';
import type { Unsimulatable } from '../types/planner/Unsimulatable';

/** What the rotation casts that the engine only partly does: read off one fight. */
export function engineGaps(profile: CharacterProfile, role: Role): Unsimulatable[] {
  const once = { ...profile, simulation: { ...profile.simulation, iterations: 1 } };
  const batches =
    role === 'healer' ? [runHealerBatch(once, 'tank'), runHealerBatch(once, 'raid')] : [runProfileBatch(once)];
  const gaps = new Map<string, string>();
  for (const batch of batches) {
    for (const ability of batch.castButNotSimulated) gaps.set(ability.abilityName, ability.reason);
    if (batch.petCaveat) gaps.set('Pet', batch.petCaveat);
  }
  return [...gaps].map(([name, reason]) => ({ name, reason }));
}
