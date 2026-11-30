import type { SourceLookup } from "@/games/wow-forever/data/sourceDecode";
import type { CraftingByProfession } from "@/games/wow-forever/types/auctionHouse/craftingByProfession";
import type { FarmLookup } from "@/games/wow-forever/types/farm/farmLookup";
import type { RecipeEntry } from "@/games/wow-forever/types/recipes/recipeEntry";

/** What the farm page joins: every recipe, and where every material comes from. */
export interface FarmData {
  entries: readonly RecipeEntry[];
  crafting: CraftingByProfession;
  foodSources: SourceLookup;
  farm: FarmLookup;
}
