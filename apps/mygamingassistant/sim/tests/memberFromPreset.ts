/**
 * A made-up member who wears and knows exactly what an engine preset does, in
 * the backend export's shape. No real character data.
 */
import { RACES } from '../vendor/simforever/src/game/character/definitions';
import type { EquipmentSlot } from '../vendor/simforever/src/game/items/Item';
import { ITEMS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import { CLASS_BY_BLIZZARD_ID } from '../src/config/classes';
import { ENGINE_TALENT_BY_ID } from '../src/member/talentMap';
import { MEMBER_PRESETS } from '../src/presets/memberPresets';
import type { SimItem } from '../src/types/SimItem';
import type { SimMember } from '../src/types/SimMember';

const BLIZZARD_SLOTS: Record<EquipmentSlot, [slot: string, inventoryType: string]> = {
  head: ['HEAD', 'HEAD'],
  neck: ['NECK', 'NECK'],
  shoulders: ['SHOULDER', 'SHOULDER'],
  cloak: ['BACK', 'CLOAK'],
  chest: ['CHEST', 'CHEST'],
  wrists: ['WRIST', 'WRIST'],
  gloves: ['HANDS', 'HAND'],
  waist: ['WAIST', 'WAIST'],
  legs: ['LEGS', 'LEGS'],
  feet: ['FEET', 'FEET'],
  ring1: ['FINGER_1', 'FINGER'],
  ring2: ['FINGER_2', 'FINGER'],
  trinket1: ['TRINKET_1', 'TRINKET'],
  trinket2: ['TRINKET_2', 'TRINKET'],
  mainHand: ['MAIN_HAND', 'WEAPON'],
  offHand: ['OFF_HAND', 'WEAPON'],
  twoHand: ['MAIN_HAND', 'TWOHWEAPON'],
  shield: ['OFF_HAND', 'SHIELD'],
  ranged: ['RANGED', 'RANGED'],
  relic: ['RANGED', 'RELIC'],
};

export function item(slot: EquipmentSlot, itemId: number, changes: Partial<SimItem> = {}): SimItem {
  const [blizzardSlot, inventoryType] = BLIZZARD_SLOTS[slot];
  return {
    slot: blizzardSlot,
    item_id: itemId,
    name: ITEMS_BY_ID.get(itemId)?.name ?? 'Made-up Item',
    inventory_type: inventoryType,
    enchantments: [],
    permanently_enchanted: false,
    armor: null,
    stats: [],
    ...changes,
  };
}

export function memberFromPreset(presetId: string, changes: Partial<SimMember> = {}): SimMember {
  const preset = MEMBER_PRESETS.find((candidate) => candidate.id === presetId)!;
  const profile = preset.build();
  const classId = [...CLASS_BY_BLIZZARD_ID].find(([, id]) => id === preset.characterClass)![0];
  const talents = Object.entries(profile.talents).map(([engineId, rank]) => {
    const [id] = [...ENGINE_TALENT_BY_ID].find(
      ([, talent]) => talent.characterClass === preset.characterClass && talent.id === engineId,
    )!;
    return { id, rank };
  });
  return {
    slug: 'test-member',
    class_id: classId,
    race: RACES.find((race) => race.id === profile.character.race)!.name,
    level: 60,
    talents,
    items: Object.entries(profile.equipment).map(([slot, equipped]) =>
      item(slot as EquipmentSlot, equipped!.itemId),
    ),
    sheet_hash: 'test',
    ...changes,
  };
}

/** The member with one of their items changed. */
export function withItem(member: SimMember, slot: string, changes: Partial<SimItem>): SimMember {
  return { ...member, items: member.items.map((i) => (i.slot === slot ? { ...i, ...changes } : i)) };
}

/**
 * A random-suffix belt as the armory prints it: the client's Councillor's Sash (10103) holds no
 * stats, the suffix's lines are the armory's. Made up, like every roll here.
 */
export const ROLLED_RING: Partial<SimItem> = {
  slot: 'FINGER_1',
  item_id: 11118,
  name: 'Archaedic Stone of Strength',
  inventory_type: 'FINGER',
  armor: null,
  stats: ['+12 Strength', '+50 Bonus Armor'],
};

export const ROLLED_SASH: Partial<SimItem> = {
  slot: 'WAIST',
  item_id: 10103,
  name: "Councillor's Sash of Healing",
  inventory_type: 'WAIST',
  armor: '39 Armor',
  stats: ['+12 Spell Damage', '+37 Spell Healing'],
};
