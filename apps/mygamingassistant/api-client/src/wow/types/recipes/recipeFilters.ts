import type { RecipeCategory } from "./recipeCategory";
import type { RecipeProfession } from "./recipeProfession";

/** The Recipes page's search, kept in the URL. */
export interface RecipeFilters {
  query: string;
  profession: RecipeProfession | undefined;
  category: RecipeCategory | undefined;
}
