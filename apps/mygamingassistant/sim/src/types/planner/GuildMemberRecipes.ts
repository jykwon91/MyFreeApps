/** The fields of one member of the backend's public `GET /api/wow/guilds/{slug}/help` the planner reads. */
export interface GuildMemberRecipes {
  readonly slug: string;
  /** Blizzard SkillLineAbility ids. */
  readonly recipe_ability_ids: readonly number[];
  readonly professions: readonly { readonly name: string; readonly skill: number }[];
  /** False when the professions weren't sent: the empty list says nothing. */
  readonly professions_known: boolean;
}
