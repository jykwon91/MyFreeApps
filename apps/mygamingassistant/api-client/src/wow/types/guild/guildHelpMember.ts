import type { GuildHelpEquippedItem } from "./guildHelpEquippedItem";
import type { GuildHelpProfession } from "./guildHelpProfession";
import type { GuildMemberTalentTree } from "./guildMemberTalentTree";

/** One live guild member with their latest stored sheet data (`GET /api/wow/guilds/{slug}/help`). */
export interface GuildHelpMember {
  slug: string;
  name: string;
  surname: string;
  class_name: string | null;
  level: number;
  /** Items the member currently wears. */
  equipped: GuildHelpEquippedItem[];
  /**
   * Blizzard SkillLineAbility ids for every known recipe across all professions.
   * Map to crafting-file spell ids via `recipeSpell()`.
   */
  recipe_ability_ids: number[];
  professions: GuildHelpProfession[];
  /** False when Blizzard didn't send them, so an empty `professions` says nothing. */
  professions_known: boolean;
  /** Active talent tree point totals; null when never fetched or last call failed. */
  talents: GuildMemberTalentTree[] | null;
}
