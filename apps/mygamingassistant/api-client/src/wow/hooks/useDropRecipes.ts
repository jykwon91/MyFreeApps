import { LOAD_STATUS } from "../data/loadStatus";
import { loadDropRecipes } from "../lib/dropRecipes/loadDropRecipes";
import type { DropRecipesState } from "../types/dropRecipes/dropRecipesState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The drop-only recipes of every crafting profession, for the Drop-only recipes page; asked for again in place if the load fails. */
export function useDropRecipes(): DropRecipesState {
  const state = useRetryableLoad(loadDropRecipes);
  if (state.status === "ready") return { status: LOAD_STATUS.ready, recipes: state.data };
  if (state.status === "error") return { status: LOAD_STATUS.error, retry: state.retry, retrying: state.retrying };
  return { status: LOAD_STATUS.loading };
}
