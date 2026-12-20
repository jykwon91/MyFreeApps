import type { SourceLookup } from "../../data/sourceDecode";
import type { CraftingByProfession } from "../auctionHouse/craftingByProfession";
import type { ItemCategoryIndex } from "../auctionHouse/itemCategoryIndex";
import type { FoodRecord } from "../food";
import type { WowIconFile } from "../icons/wowIconFile";

/** Everything the Recipes page joins into one list. */
export interface RecipeBookInput {
  crafting: CraftingByProfession;
  foods: readonly FoodRecord[];
  /** Cooked item id -> Cooking skill a Classic trainer asks. */
  foodTrainerSkills: Readonly<Record<string, number>>;
  /** Cooking recipe sources, keyed by the food's id. */
  foodSources: SourceLookup;
  categories: ItemCategoryIndex;
  /** The icon map, passed in so building the book is what loads it. */
  icons: WowIconFile;
}
