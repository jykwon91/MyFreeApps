import type { RecipeEntry } from "../../types/recipes/recipeEntry";

/** A crafting recipe's spell id, from its `${profession}:${spell}` key. */
export function recipeSpell(entry: Pick<RecipeEntry, "key">): number {
  return Number(entry.key.split(":")[1]);
}
