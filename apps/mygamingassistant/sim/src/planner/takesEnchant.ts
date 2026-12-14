import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';

/** Whether the slot holds something this enchant could still go on. */
export function takesEnchant(profile: CharacterProfile, slot: EquipmentSlot, enchantId: number | null): boolean {
  const worn = profile.equipment[slot];
  if (!worn || worn.enchantId === enchantId) return false;
  // An off hand holds frills as well as weapons, and a weapon enchant needs a weapon.
  const weaponSlot = slot === 'mainHand' || slot === 'offHand' || slot === 'twoHand';
  return !weaponSlot || !!ITEMS_BY_ID.get(worn.itemId)?.weapon;
}
