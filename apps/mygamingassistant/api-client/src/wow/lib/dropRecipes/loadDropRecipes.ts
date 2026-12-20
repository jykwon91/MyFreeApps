import { loadAllCraftingData } from "../../crafting/loadCraftingData";
import { loadWowIconFile } from "../../data/icons/loadWowIconFile";
import { buildDropRecipes } from "./buildDropRecipes";
import type { DropRecipe } from "../../types/dropRecipes/dropRecipe";

let cached: Promise<readonly DropRecipe[]> | null = null;

/** Every drop-only recipe, built once (a failed load is tried again next time). */
export function loadDropRecipes(): Promise<readonly DropRecipe[]> {
  if (!cached) {
    cached = Promise.all([loadAllCraftingData(), loadWowIconFile()])
      .then(([crafting, icons]) => buildDropRecipes(crafting, icons))
      .catch((error: unknown) => {
        cached = null;
        throw error;
      });
  }
  return cached;
}
