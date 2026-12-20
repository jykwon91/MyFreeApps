import { DROP_RECIPE_SOURCE_LABELS, DROP_RECIPE_TRADE_LABELS } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { withChipKinds } from "./withChipKinds";

/** What a removed chip puts back. */
type Clears = Partial<Pick<DropRecipeFilters, "source" | "trade">>;

/**
 * The Filters sheet's choices that are on (where it drops, whether you can buy it), as the chips above the list. The
 * chips, the Filters button's count and the empty state's wording all read this one list.
 */
export function dropRecipeFilterBarChips(filters: Pick<DropRecipeFilters, "source" | "trade">) {
  const chips: { key: string; label: string; clears: Clears }[] = [];
  if (filters.source) chips.push({ key: "source", label: DROP_RECIPE_SOURCE_LABELS[filters.source], clears: { source: null } });
  if (filters.trade) chips.push({ key: "trade", label: DROP_RECIPE_TRADE_LABELS[filters.trade], clears: { trade: null } });
  return withChipKinds(chips);
}
