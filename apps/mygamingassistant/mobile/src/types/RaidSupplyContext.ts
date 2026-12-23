import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";

/** What a consumable's "How to get it" reads besides the item: the recipes, the Classic sources, the auction prices and the player. */
export interface RaidSupplyContext {
  /** The recipes that make the crafted consumables; null while they load or when they didn't. */
  recipes: ReadonlyMap<number, CraftRecipe> | null;
  isLoadingRecipes: boolean;
  sources: SourceLookup;
  prices: AuctionPrices | null;
  player: PlayerSettings;
}
