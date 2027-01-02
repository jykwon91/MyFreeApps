import type { RecipeDetailResponse } from "@myrecipes/api-client/types/recipe/recipe";

/**
 * Whether a loaded recipe belongs to another user. The phone only shows the signed-in user's own
 * recipes, so a link to someone else's shared recipe is treated as not found: those are read on the
 * website.
 */
export function isSomeoneElsesRecipe(recipe: Pick<RecipeDetailResponse, "is_owner"> | undefined): boolean {
  return recipe?.is_owner === false;
}
