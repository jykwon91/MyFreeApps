import type { WowClassId } from "../../data/classes";
import type { ClientItemsState } from "../../hooks/useClientItems";
import type { ItemCategoriesState } from "../../hooks/useItemCategories";
import type { ActiveAuctionFilter } from "./activeAuctionFilter";
import type { AuctionBisState } from "./auctionBisState";
import type { BisPick } from "./bisPick";
import type { ItemCategoryIndex } from "./itemCategoryIndex";
import type { ClientItem } from "../clientItem";

/** What the Auction house's gear, category and top-pick filters read, with the three loads behind them. */
export interface AuctionGearData {
  /** The game's item list; asked for only once a gear filter is on, the gear group is open or the caller needs it. */
  gear: ClientItemsState;
  /** The item categories; asked for only once a category is picked. */
  categories: ItemCategoriesState;
  /** The top picks; asked for only while the top-picks filter is on. */
  bis: AuctionBisState;
  /** The class the gear filters and picks are for: the one picked, else the player's. */
  gearClass: WowClassId;
  classLabel: string;
  /** The level the top picks are for. */
  bisLevel: number;
  /** The player's saved level (else 60). */
  playerLevel: number;
  playerClass: WowClassId;
  /** Null until loaded. */
  gearById: ReadonlyMap<number, ClientItem> | null;
  categoriesIndex: ItemCategoryIndex | null;
  bisPicks: ReadonlyMap<number, BisPick> | null;
  /** The filters that are on, named. */
  active: readonly ActiveAuctionFilter[];
  /** A filter that is on is still waiting for its data. */
  isPending: boolean;
}
