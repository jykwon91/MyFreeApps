/** Every change the guild can make to one member that the sim can run. */
import { resolveCombatStyle } from '../../vendor/simforever/src/game/character/combatStyles';
import { RACES } from '../../vendor/simforever/src/game/character/definitions';
import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';
import { ITEMS_BY_ID } from '../../vendor/simforever/src/game/items/itemData';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { SIM_LEVEL } from '../config/level';
import { CLIENT_ITEMS } from '../items/clientItems';
import { weaponProblems } from '../member/weaponProblems';
import { profileIssues } from '../runCheckedBatch';
import type { Candidate } from '../types/planner/Candidate';
import type { CraftableItem } from '../types/planner/CraftableItem';
import type { Craftables } from '../types/planner/Craftables';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';
import { applyCandidate } from './applyCandidate';

/** Two slots that take the same kind of thing; a second copy of a ring or trinket may not be allowed. */
const TWIN_SLOT: Partial<Record<EquipmentSlot, EquipmentSlot>> = {
  ring1: 'ring2',
  ring2: 'ring1',
  trinket1: 'trinket2',
  trinket2: 'trinket1',
};

/** false when the member can't; a string says what they need when their skills aren't known. */
function skillNeed(itemId: number, member: GuildMemberRecipes | undefined, data: GameData): string | null | false {
  const requires = data.requires[itemId];
  if (!requires) return null;
  const [skill, rank] = requires;
  if (!member?.professions_known) return `needs ${skill} ${rank}`;
  return member.professions.some((p) => p.name === skill && p.skill >= rank) ? null : false;
}

function itemCandidates(
  profile: CharacterProfile,
  item: CraftableItem,
  member: GuildMemberRecipes | undefined,
  data: GameData,
): Candidate[] {
  const { name: slug, race } = profile.character;
  const { itemId, name, crafters } = item;
  if (item.bindsOnPickup && !crafters.includes(slug)) return [];
  const side = data.side[itemId];
  if (side && side !== RACES.find((candidate) => candidate.id === race)?.faction) return [];
  if ((CLIENT_ITEMS.get(itemId)?.requiredLevel ?? 0) > SIM_LEVEL) return [];
  const needs = skillNeed(itemId, member, data);
  if (needs === false) return [];

  return ITEMS_BY_ID.get(itemId)!
    .slots.filter((slot) => profile.equipment[slot]?.itemId !== itemId)
    .filter((slot) => {
      const twin = TWIN_SLOT[slot];
      return !twin || profile.equipment[twin]?.itemId !== itemId;
    })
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
  const enchants = craftables.enchants.flatMap(({ enchantId, name, slots, crafters }) =>
    slots
      .filter((slot) => {
        const worn = profile.equipment[slot];
        if (!worn || worn.enchantId === enchantId) return false;
        // An off hand holds frills as well as weapons, and a weapon enchant needs a weapon.
        const weaponSlot = slot === 'mainHand' || slot === 'offHand' || slot === 'twoHand';
        return !weaponSlot || !!ITEMS_BY_ID.get(worn.itemId)?.weapon;
      })
      .map((slot): Candidate => ({ kind: 'enchant', slot, enchantId, name, crafters })),
  );
  return [...items, ...enchants].filter((candidate) => runs(applyCandidate(profile, candidate).profile));
}
