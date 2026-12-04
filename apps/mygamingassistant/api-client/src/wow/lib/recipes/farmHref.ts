import { FARM_PAGE_PATH, FARM_PARAMS } from "../../data/farm/farmConfig";
import type { RecipeEntry } from "../../types/recipes/recipeEntry";

/** The page that says where to farm a recipe's materials. */
export function farmHref(entry: Pick<RecipeEntry, "key">): string {
  return `${FARM_PAGE_PATH}?${new URLSearchParams({ [FARM_PARAMS.recipe]: entry.key }).toString()}`;
}
