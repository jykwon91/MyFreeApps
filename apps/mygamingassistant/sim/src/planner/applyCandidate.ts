import { equipExclusive } from '../../vendor/simforever/src/game/items/equipRules';
import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ENCHANTS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { syncDefaultRotation } from '../../vendor/simforever/src/profiles/rotation';
import type { AppliedCandidate } from '../types/planner/AppliedCandidate';
import type { Candidate } from '../types/planner/Candidate';

/**
 * The profile with a candidate in it. A crafted item takes over the worn item's
 * enchant where that enchant fits it, as the member would enchant it again.
 */
export function applyCandidate(profile: CharacterProfile, candidate: Candidate): AppliedCandidate {
  const { slot } = candidate;
  const worn = profile.equipment[slot];

  if (candidate.kind === 'enchant') {
    if (!worn) throw new Error(`nothing in ${slot} to enchant`);
    const equipment = { ...profile.equipment, [slot]: { ...worn, enchantId: candidate.enchantId } };
    return { profile: syncDefaultRotation({ ...profile, equipment }), changedSlots: [slot], assumptions: [] };
  }

  const enchant = worn?.enchantId === undefined ? undefined : ENCHANTS_BY_ID.get(worn.enchantId);
  const carried = enchant?.slots.includes(slot) ? enchant : undefined;
  const next = { itemId: candidate.itemId, ...(carried ? { enchantId: carried.id } : {}) };
  const equipment = equipExclusive(profile.equipment, slot, next);
  const removed = (Object.keys(profile.equipment) as EquipmentSlot[]).filter((other) => !(other in equipment));
  const assumptions = [
    ...(carried ? [`${slot}: the new item gets your ${carried.name} enchant again`] : []),
    ...(enchant && !carried ? [`${slot}: your ${enchant.name} enchant doesn't go on the new item`] : []),
    ...removed.map((other) => `${other}: emptied to make room`),
    ...(candidate.needs ? [candidate.needs] : []),
  ];
  return { profile: syncDefaultRotation({ ...profile, equipment }), changedSlots: [slot, ...removed], assumptions };
}
