import type { RecipeItemRow } from "./recipeItemRow";

/** data/professions/crafting/recipeItems.json: every recipe item's tooltip data, with each reagent's name once. */
export interface RecipeItemFile {
  reagents: Readonly<Record<string, string>>;
  items: Readonly<Record<string, RecipeItemRow>>;
}
