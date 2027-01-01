/** Blizzard's recipe id (the client's SkillLineAbility row) → the recipe spell our crafting files use, by the id as text. */
export type RecipeSpellFile = Readonly<Record<string, number>>;
