import { FARM_PAGE_PATH, FARM_PARAMS } from "@/games/wow-forever/data/farm/farmConfig";
import type { RecipeEntry } from "@/games/wow-forever/types/recipes/recipeEntry";

/** The page that says where to farm a recipe's materials. */
export function farmHref(entry: Pick<RecipeEntry, "key">): string {
  return `${FARM_PAGE_PATH}?${new URLSearchParams({ [FARM_PARAMS.recipe]: entry.key }).toString()}`;
}
