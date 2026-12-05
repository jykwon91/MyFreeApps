import type { CraftingFile, CraftRecipe } from "../types/crafting";

/** A profession's recipes keyed by the spell that crafts them. */
export function recipesBySpell(file: CraftingFile): ReadonlyMap<number, CraftRecipe> {
  return new Map(file.recipes.map((r) => [r.spell, r]));
}
