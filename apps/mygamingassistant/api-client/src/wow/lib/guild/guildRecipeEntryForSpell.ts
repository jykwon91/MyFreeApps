import { guideProfession } from "../character/characterProfessions";
import { findRecipeEntry } from "../recipes/recipeEntryLookup";
import { recipeProfession } from "../recipes/recipeProfession";
import type { GuildRecipe } from "../../types/guild/guildRecipe";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";
import type { RecipeEntryLookup } from "../../types/recipes/recipeEntryLookup";

/**
 * Our recipe data for a guild recipe, given the recipe spell behind its Blizzard id (null when our data has none): by that spell,
 * else by name in its profession. Null for a profession or recipe our data doesn't have. The caller brings the spell, so a
 * screen can load the large id map only when it needs it.
 */
export function guildRecipeEntryForSpell(recipe: Pick<GuildRecipe, "name" | "profession_id">, spell: number | null, lookup: RecipeEntryLookup): RecipeEntry | null {
  const profession = recipeProfession(guideProfession(recipe.profession_id));
  if (profession === null) return null;
  return findRecipeEntry(lookup, profession, spell, recipe.name);
}
