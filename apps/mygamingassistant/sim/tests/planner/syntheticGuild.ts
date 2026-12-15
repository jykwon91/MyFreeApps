/** Made-up guild mates and what they know how to make. Recipes and items are the game's; nobody is real. */
import { loadGameData } from '../../src/planner/loadGameData';
import type { GuildMemberRecipes } from '../../src/types/planner/GuildMemberRecipes';
import { item, memberFromPreset } from '../memberFromPreset';
import type { SimMember } from '../../src/types/SimMember';

export const DATA = loadGameData();

export const SPELL = {
  imperialChest: 16663,
  lionheartHelm: 16729,
  arcaniteReaper: 16994,
  engineerGoggles: 19825,
  agilityTwoHand: 27837,
  staminaShield: 20017,
  crusader: 20034,
  minorStamina: 7418,
  minorAbsorption: 7426,
  /** Enchant Cloak - Greater Fire Resistance: +15 Fire Resistance. */
  greaterFireResistance: 25081,
  /** Enchant 2H Weapon - Minor Impact and Enchant Weapon - Greater Striking: the client's one Weapon Damage +4. */
  minorImpact: 7745,
  greaterStriking: 13943,
} as const;

export function guildMate(slug: string, spells: readonly number[], changes: Partial<GuildMemberRecipes> = {}) {
  const abilityIds = spells.map((spell) => {
    const found = [...DATA.spellByAbilityId].find(([, candidate]) => candidate === spell);
    if (!found) throw new Error(`no recipe ability for spell ${spell}`);
    return found[0];
  });
  return { slug, recipe_ability_ids: abilityIds, professions: [], professions_known: true, ...changes };
}

/** A warrior in the arms preset's gear, but with a belt where the preset has a much better one. */
export function armsMember(slug = 'test-member'): SimMember {
  const member = memberFromPreset('two_hand_arms', { slug });
  return { ...member, items: member.items.map((i) => (i.slot === 'CHEST' ? item('chest', WEAK_CHEST_ID) : i)) };
}

/** Rough Copper Vest. */
export const WEAK_CHEST_ID = 10421;
