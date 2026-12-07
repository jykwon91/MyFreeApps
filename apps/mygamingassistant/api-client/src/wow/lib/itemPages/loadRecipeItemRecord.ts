import { decodeRecipeItem } from "./decodeRecipeItem";
import type { RecipeItem } from "../../types/itemPages/recipeItem";
import type { RecipeItemFile } from "../../types/itemPages/recipeItemFile";

/** What a recipe item's tooltip reads (a ~250 KB generated file, instead of a crafting file), or null when the item teaches no recipe. */
export async function loadRecipeItemRecord(itemId: number): Promise<RecipeItem | null> {
  const file = (await import("../../data/professions/crafting/recipeItems.json")).default as unknown as RecipeItemFile;
  return decodeRecipeItem(itemId, file);
}
