import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';

/** Two slots that take the same kind of thing; a second copy of a ring or trinket may not be allowed. */
const TWIN_SLOT: Partial<Record<EquipmentSlot, EquipmentSlot>> = {
  ring1: 'ring2',
  ring2: 'ring1',
  trinket1: 'trinket2',
  trinket2: 'trinket1',
};

/** Whether the item is already in the slot, or in its twin. */
export function isWorn(profile: CharacterProfile, itemId: number, slot: EquipmentSlot): boolean {
  const twin = TWIN_SLOT[slot];
  return profile.equipment[slot]?.itemId === itemId || (!!twin && profile.equipment[twin]?.itemId === itemId);
}
