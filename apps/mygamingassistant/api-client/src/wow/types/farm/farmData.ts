import type { SourceLookup } from "../../data/sourceDecode";
import type { CraftingByProfession } from "../auctionHouse/craftingByProfession";
import type { FarmLookup } from "./farmLookup";
import type { RecipeEntry } from "../recipes/recipeEntry";

/** What the farm page joins: every recipe, and where every material comes from. */
export interface FarmData {
  entries: readonly RecipeEntry[];
  crafting: CraftingByProfession;
  foodSources: SourceLookup;
  farm: FarmLookup;
}
