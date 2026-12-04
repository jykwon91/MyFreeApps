import { useEffect, useState } from "react";
import { LOAD_STATUS } from "../data/loadStatus";
import { loadRecipeBook } from "../lib/recipes/loadRecipeBook";
import type { RecipeBookState } from "../types/recipes/recipeBookState";
import type { RecipeEntry } from "../types/recipes/recipeEntry";
import { reloadApp } from "../lib/platform/reloadApp";

/** Every recipe, crafting and Cooking, joined once for the Recipes page. */
export function useRecipeBook(): RecipeBookState {
  const [entries, setEntries] = useState<readonly RecipeEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadRecipeBook().then(
      (loaded) => live && setEntries(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (entries) return { status: LOAD_STATUS.ready, entries };
  if (failed) return { status: LOAD_STATUS.error, retry: reloadApp };
  return { status: LOAD_STATUS.loading };
}
