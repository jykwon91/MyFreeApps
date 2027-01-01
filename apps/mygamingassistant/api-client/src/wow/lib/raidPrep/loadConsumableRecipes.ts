import { loadCraftingRecipeFile } from "../../crafting/loadCraftingData";
import type { CraftingProfession, CraftRecipe } from "../../types/crafting";
import type { RaidPrepItem } from "../../types/raidPrep/raidPrepItem";

/** The recipes that make these consumables, by spell id: every recipe of each profession that makes one. */
export async function loadConsumableRecipes(items: Readonly<Record<string, RaidPrepItem>>): Promise<ReadonlyMap<number, CraftRecipe>> {
  const professions = new Set<CraftingProfession>(Object.values(items).flatMap((i) => (i.craft ? [i.craft.profession] : [])));
  const files = await Promise.all([...professions].map(loadCraftingRecipeFile));
  return new Map(files.flatMap((file) => file.recipes.map((r) => [r.spell, r] as const)));
}
