import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';

/**
 * The slot an enchanting recipe's name states ("Enchant Boots - Agility") to the
 * engine slots it can go on. The engine's own enchant narrows this further.
 */
export const ENGINE_SLOTS_BY_RECIPE_SLOT: ReadonlyMap<string, readonly EquipmentSlot[]> = new Map<
  string,
  readonly EquipmentSlot[]
>([
  ['Bracer', ['wrists']],
  ['Cloak', ['cloak']],
  ['Chest', ['chest']],
  ['Boots', ['feet']],
  ['Gloves', ['gloves']],
  ['Shield', ['shield']],
  ['Weapon', ['mainHand', 'offHand', 'twoHand']],
  ['2H Weapon', ['twoHand']],
  ['Necklace', ['neck']],
]);
