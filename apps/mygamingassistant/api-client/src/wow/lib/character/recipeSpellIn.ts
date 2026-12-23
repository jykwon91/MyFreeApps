import type { RecipeSpellFile } from "../../types/character/recipeSpellFile";

/** The recipe spell behind a Blizzard recipe id in a loaded map, or null for one our data doesn't know. (`recipeSpell` reads the bundled map itself.) */
export function recipeSpellIn(spells: RecipeSpellFile, recipeId: number): number | null {
  return spells[String(recipeId)] ?? null;
}
