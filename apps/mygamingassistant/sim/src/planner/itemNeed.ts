import { RACES } from '../../vendor/simforever/src/game/character/definitions';
import type { CharacterProfile } from '../../vendor/simforever/src/profiles/CharacterProfile';
import { SIM_LEVEL } from '../config/level';
import { CLIENT_ITEMS } from '../items/clientItems';
import type { GameData } from '../types/planner/GameData';
import type { GuildMemberRecipes } from '../types/planner/GuildMemberRecipes';

/** false when the member can't; a string says what they need when their skills aren't known. */
function skillNeed(itemId: number, member: GuildMemberRecipes | undefined, data: GameData): string | null | false {
  const requires = data.requires[itemId];
  if (!requires) return null;
  const [skill, rank] = requires;
  if (!member?.professions_known) return `needs ${skill} ${rank}`;
  return member.professions.some((p) => p.name === skill && p.skill >= rank) ? null : false;
}

/**
 * Whether this member could get and use a crafted item, whatever it does: false when they can't,
 * else the profession skill they would need, if that isn't known to be theirs.
 */
export function itemNeed(
  profile: CharacterProfile,
  item: { readonly itemId: number; readonly bindsOnPickup: boolean; readonly crafters: readonly string[] },
  member: GuildMemberRecipes | undefined,
  data: GameData,
): string | null | false {
  const { name: slug, race } = profile.character;
  const { itemId, bindsOnPickup, crafters } = item;
  if (bindsOnPickup && !crafters.includes(slug)) return false;
  const side = data.side[itemId];
  if (side && side !== RACES.find((candidate) => candidate.id === race)?.faction) return false;
  if ((CLIENT_ITEMS.get(itemId)?.requiredLevel ?? 0) > SIM_LEVEL) return false;
  return skillNeed(itemId, member, data);
}
