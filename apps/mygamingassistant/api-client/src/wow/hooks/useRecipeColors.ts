import { loadRecipeColors } from "../lib/character/loadRecipeColors";
import type { RecipeColors } from "../types/character/recipeColors";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The recipe colours, loaded once a crafting card opens and asked for again in place if that fails. */
export function useRecipeColors(): RetryableLoad<RecipeColors> {
  return useRetryableLoad(loadRecipeColors);
}
