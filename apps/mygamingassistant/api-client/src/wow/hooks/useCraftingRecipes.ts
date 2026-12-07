import { useCallback } from "react";
import { loadCraftingRecipeFile } from "../crafting/loadCraftingRecipeFile";
import { recipesBySpell } from "../crafting/recipesBySpell";
import type { CraftingProfession, CraftRecipe } from "../types/crafting";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** One crafting profession's recipes by spell, from its recipe file alone. */
export function useCraftingRecipes(profession: CraftingProfession): RetryableLoad<ReadonlyMap<number, CraftRecipe>> {
  const load = useCallback(() => loadCraftingRecipeFile(profession).then(recipesBySpell), [profession]);
  return useRetryableLoad(load);
}
