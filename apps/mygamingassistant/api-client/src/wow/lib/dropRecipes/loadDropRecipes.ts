import { loadAllCraftingData } from "../../crafting/loadCraftingData";
import { loadWowIconFile } from "../../data/icons/loadWowIconFile";
import { buildDropRecipes } from "./buildDropRecipes";
import type { DropRecipe } from "../../types/dropRecipes/dropRecipe";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** Every drop-only recipe, built once (a failed load is tried again next time). */
export const loadDropRecipes = memoizeUntilFailure<readonly DropRecipe[]>(() =>
  Promise.all([loadAllCraftingData(), loadWowIconFile()]).then(([crafting, icons]) => buildDropRecipes(crafting, icons)),
);
