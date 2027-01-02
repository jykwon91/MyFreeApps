import { useGetRecipeQuery } from "@myrecipes/api-client/store/recipesApi";
import { isNotFoundError } from "@myrecipes/api-client/utils/isNotFoundError";
import type { RecipeDetailResponse } from "@myrecipes/api-client/types/recipe/recipe";
import { recipeAccess } from "../utils/recipeAccess";

/** `failed`: the recipe couldn't be loaded (offline, server error), so its ownership is unknown. */
export type OwnRecipeAccess = "loading" | "own" | "not_found" | "failed";

/**
 * Whether the screen for one of a recipe's parts (a version, its history, a diff) may show it: the
 * recipe is loaded and the signed-in user's own. Usually the recipe is already cached from the screen
 * that opened this one. `retry` asks for it again.
 */
export function useOwnRecipeAccess(recipeId: string): {
  access: OwnRecipeAccess;
  recipe: RecipeDetailResponse | undefined;
  retry: () => void;
} {
  const { currentData: recipe, error, isError, refetch } = useGetRecipeQuery(recipeId);
  const loaded = recipeAccess(recipe);
  let access: OwnRecipeAccess = loaded;
  if (loaded === "loading" && isError) access = isNotFoundError(error) ? "not_found" : "failed";
  return { access, recipe, retry: () => void refetch() };
}
