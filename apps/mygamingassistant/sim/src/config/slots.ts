import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';

/** Blizzard slots that always mean one engine slot. */
export const ENGINE_SLOT_BY_BLIZZARD_SLOT: ReadonlyMap<string, EquipmentSlot> = new Map<string, EquipmentSlot>([
  ['HEAD', 'head'],
  ['NECK', 'neck'],
  ['SHOULDER', 'shoulders'],
  ['BACK', 'cloak'],
  ['CHEST', 'chest'],
  ['WRIST', 'wrists'],
  ['HANDS', 'gloves'],
  ['WAIST', 'waist'],
  ['LEGS', 'legs'],
  ['FEET', 'feet'],
  ['FINGER_1', 'ring1'],
  ['FINGER_2', 'ring2'],
  ['TRINKET_1', 'trinket1'],
  ['TRINKET_2', 'trinket2'],
]);

/** Slots with nothing a fight uses: looks, and the ammunition the engine already assumes. */
export const IGNORED_BLIZZARD_SLOTS: ReadonlySet<string> = new Set(['SHIRT', 'TABARD', 'AMMO']);
