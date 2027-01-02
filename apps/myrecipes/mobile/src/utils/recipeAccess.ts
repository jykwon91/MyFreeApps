import type { RecipeDetailResponse } from "@myrecipes/api-client/types/recipe/recipe";

/** Whether the phone may show a loaded recipe: still loading, the signed-in user's own, or not theirs. */
export type RecipeAccess = "loading" | "own" | "not_found";

/**
 * The phone only shows the signed-in user's own recipes, so a link to someone else's shared recipe
 * is treated as not found: those are read on the website. Nothing shows until the recipe has loaded
 * and says it is the user's own (`is_owner === true`); a recipe that says anything else, or doesn't
 * say, is not found.
 */
export function recipeAccess(recipe: Pick<RecipeDetailResponse, "is_owner"> | undefined): RecipeAccess {
  if (recipe === undefined) return "loading";
  return recipe.is_owner === true ? "own" : "not_found";
}
