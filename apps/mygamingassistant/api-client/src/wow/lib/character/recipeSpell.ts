import recipeSpells from "../../data/character/recipeSpells.json";
import type { RecipeSpellFile } from "../../types/character/recipeSpellFile";
import { recipeSpellIn } from "./recipeSpellIn";

/** Blizzard's recipe id (the client's SkillLineAbility row) → the recipe spell our crafting files use. */
const RECIPE_SPELLS: RecipeSpellFile = recipeSpells.spells;

/** The recipe spell behind a Blizzard recipe id, or null for one our data doesn't know. */
export function recipeSpell(recipeId: number): number | null {
  return recipeSpellIn(RECIPE_SPELLS, recipeId);
}
