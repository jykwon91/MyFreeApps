/**
 * The guild's crafts the sim can't run that could go in one of a member's slots, so a possible
 * upgrade is named rather than missed. The rules for who can wear what are the candidates' own.
 */
import { resolveCombatStyle } from '../../vendor/simforever/src/game/character/combatStyles';
import { hasProficiency } from '../../vendor/simforever/src/game/character/proficiency';
import { canEquip, equipExclusive } from '../../vendor/simforever/src/game/items/equipRules';
import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { buildItem } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { CLIENT_ITEMS, toRawItem } from '../items/clientItems';
import { weaponProblems } from '../member/weaponProblems';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import type { UncomparedCraft } from '../types/planner/UncomparedCraft';
import type { UnsimulatableCraft } from '../types/planner/UnsimulatableCraft';
import { isWorn } from './isWorn';
import { itemNeed } from './itemNeed';
import { takesEnchant } from './takesEnchant';

const WEAPON_SLOTS: ReadonlySet<EquipmentSlot> = new Set(['mainHand', 'offHand', 'twoHand', 'shield']);

function itemSlots(profile: CharacterProfile, itemId: number): readonly EquipmentSlot[] {
  const { characterClass, combatStyle } = profile.character;
  const client = CLIENT_ITEMS.get(itemId)!;
  const item = buildItem(toRawItem(client));
  const style = resolveCombatStyle(characterClass, combatStyle);
  return item.slots.filter((slot) => {
    if (isWorn(profile, itemId, slot) || !canEquip(characterClass, item, slot)) return false;
    // `canEquip` knows a weapon by its damage, which is what some of these items lack.
    if (slot === 'offHand' && item.inventoryType === 'One-Hand' && !hasProficiency(characterClass, 'dual_wield')) {
      return false;
    }
    if (!WEAPON_SLOTS.has(slot)) return true;
    return weaponProblems(equipExclusive(profile.equipment, slot, { itemId }), style).length === 0;
  });
}

export function uncomparedCraftsFor(
  profile: CharacterProfile,
  unsimulatable: readonly UnsimulatableCraft[],
  member: GuildMemberRecipes | undefined,
  data: GameData,
): UncomparedCraft[] {
  return unsimulatable.flatMap((craft): UncomparedCraft[] => {
    const { kind, name, crafters } = craft;
    if (craft.kind === 'enchant') {
      return craft.slots
        .filter((slot) => takesEnchant(profile, slot, craft.enchantId))
        .map((slot) => ({ slot, kind, name, item: null, crafters }));
    }
    if (itemNeed(profile, craft, member, data) === false) return [];
    return itemSlots(profile, craft.itemId).map((slot) => ({ slot, kind, name, item: craft.itemId, crafters }));
  });
}
