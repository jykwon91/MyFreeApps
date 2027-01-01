import { useCallback } from "react";
import { useRetryableLoad } from "./useRetryableLoad";
import { loadConsumableRecipes } from "../lib/raidPrep/loadConsumableRecipes";
import type { CraftRecipe } from "../types/crafting";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import type { RaidPrepItem } from "../types/raidPrep/raidPrepItem";

/** The recipes that make these consumables, by spell id, with a way to try again when they don't load. `items` must be a stable reference. */
export function useConsumableRecipeLoad(items: Readonly<Record<string, RaidPrepItem>>): RetryableLoad<ReadonlyMap<number, CraftRecipe>> {
  const load = useCallback(() => loadConsumableRecipes(items), [items]);
  return useRetryableLoad(load);
}
