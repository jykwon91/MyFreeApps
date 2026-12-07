import recipeSpells from "../../data/character/recipeSpells.json";

/** Blizzard's recipe id (the client's SkillLineAbility row) → the recipe spell our crafting files use. */
const RECIPE_SPELLS: Readonly<Record<string, number>> = recipeSpells.spells;

/** The recipe spell behind a Blizzard recipe id, or null for one our data doesn't know. */
export function recipeSpell(recipeId: number): number | null {
  return RECIPE_SPELLS[String(recipeId)] ?? null;
}
