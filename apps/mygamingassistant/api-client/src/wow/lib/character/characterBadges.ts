import { FACTION_LABELS } from "../../data/character/characterConfig";
import type { CharacterResponse } from "../../types/character/characterResponse";

/** The short facts under a character's name: faction, then ruleset, leaving out what Blizzard didn't say. */
export function characterBadges(character: Pick<CharacterResponse, "faction" | "ruleset">): string[] {
  return [FACTION_LABELS[character.faction], character.ruleset].filter((badge): badge is string => Boolean(badge));
}
