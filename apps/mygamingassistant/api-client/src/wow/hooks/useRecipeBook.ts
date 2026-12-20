import { LOAD_STATUS } from "../data/loadStatus";
import { loadRecipeBook } from "../lib/recipes/loadRecipeBook";
import type { RecipeBookState } from "../types/recipes/recipeBookState";
import { useRetryableLoad } from "./useRetryableLoad";

/** Every recipe, crafting and Cooking, joined once for the Recipes page. A failed load is retried in place. */
export function useRecipeBook(): RecipeBookState {
  const state = useRetryableLoad(loadRecipeBook);
  if (state.status === "ready") return { status: LOAD_STATUS.ready, entries: state.data };
  if (state.status === "error") return { status: LOAD_STATUS.error, retry: state.retry, retrying: state.retrying };
  return { status: LOAD_STATUS.loading };
}
