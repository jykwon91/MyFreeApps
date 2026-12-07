import type { CraftingProfession } from "../../types/crafting";

/** The profession whose crafting file has the recipe this item teaches, or null when it teaches none (a ~40 KB generated map). */
export async function loadRecipeItemProfession(itemId: number): Promise<CraftingProfession | null> {
  const { professions } = (await import("../../data/professions/crafting/recipeItems.json")).default as {
    professions: Readonly<Record<string, CraftingProfession>>;
  };
  return professions[String(itemId)] ?? null;
}
