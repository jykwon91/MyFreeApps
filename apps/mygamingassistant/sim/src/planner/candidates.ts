/** Every change the guild can make to one member that the sim can run. */
import { resolveCombatStyle } from '../../vendor/simforever/src/game/character/combatStyles';
import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { weaponProblems } from '../member/weaponProblems';
import { profileIssues } from '../runCheckedBatch';
import type { Candidate } from '../types/planner/Candidate';
import type { CraftableItem } from '../types/planner/CraftableItem';
import type { Craftables } from '../types/planner/Craftables';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import { applyCandidate } from './applyCandidate';
import { isWorn } from './isWorn';
import { itemNeed } from './itemNeed';
import { takesEnchant } from './takesEnchant';

function itemCandidates(
  profile: CharacterProfile,
  item: CraftableItem,
  member: GuildMemberRecipes | undefined,
  data: GameData,
): Candidate[] {
  const { itemId, name, crafters } = item;
  const needs = itemNeed(profile, item, member, data);
  if (needs === false) return [];

  return ITEMS_BY_ID.get(itemId)!
    .slots.filter((slot) => !isWorn(profile, itemId, slot))
    .map((slot) => ({ kind: 'item', slot, itemId, name, crafters, needs }));
}

/** Whether the profile still is one the sim runs in full, with every weapon the style needs. */
function runs(profile: CharacterProfile): boolean {
  const { characterClass, combatStyle } = profile.character;
  return (
    profileIssues(profile).length === 0 &&
    weaponProblems(profile.equipment, resolveCombatStyle(characterClass, combatStyle)).length === 0
  );
}

export function candidatesFor(
  profile: CharacterProfile,
  craftables: Craftables,
  member: GuildMemberRecipes | undefined,
  data: GameData,
): Candidate[] {
  const items = craftables.items.flatMap((item) => itemCandidates(profile, item, member, data));
  const enchants = craftables.enchants.flatMap(({ spell, enchantId, name, slots, crafters }) =>
    slots
      .filter((slot) => takesEnchant(profile, slot, enchantId))
      .map((slot): Candidate => ({ kind: 'enchant', slot, spell, enchantId, name, crafters })),
  );
  return [...items, ...enchants].filter((candidate) => runs(applyCandidate(profile, candidate).profile));
}
