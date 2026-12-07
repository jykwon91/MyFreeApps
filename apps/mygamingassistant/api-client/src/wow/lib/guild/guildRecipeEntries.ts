import { guideProfession } from "../character/characterProfessions";
import { recipeSpell } from "../character/recipeSpell";
import { findRecipeEntry } from "../recipes/recipeEntryLookup";
import { recipeProfession } from "../recipes/recipeProfession";
import type { GuildRecipe } from "../../types/guild/guildRecipe";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";
import type { RecipeEntryLookup } from "../../types/recipes/recipeEntryLookup";

/**
 * Our recipe data for a guild recipe: by its spell (Blizzard's recipe id mapped through
 * `recipeSpells.json`), else by name in its profession. Null for a profession or recipe our data doesn't have.
 */
export function guildRecipeEntry(recipe: Pick<GuildRecipe, "id" | "name" | "profession_id">, lookup: RecipeEntryLookup): RecipeEntry | null {
  const profession = recipeProfession(guideProfession(recipe.profession_id));
  if (profession === null) return null;
  return findRecipeEntry(lookup, profession, recipeSpell(recipe.id), recipe.name);
}
