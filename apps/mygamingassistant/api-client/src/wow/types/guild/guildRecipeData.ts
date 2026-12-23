import type { RecipeEntryLookup } from "../recipes/recipeEntryLookup";

/** The data a guild recipe card needs for its icon and link. */
export interface GuildRecipeData {
  lookup: RecipeEntryLookup;
  /** Blizzard's recipe id (as text) to the recipe spell our crafting files use. */
  spells: Readonly<Record<string, number>>;
}
