import { DEFAULT_AUCTION_SORT } from "../auctionSortOptions";
import type { AuctionFilters } from "../../types/auctionHouse/auctionFilters";

/** Nothing filtered, nothing typed, the default order. */
export const NO_AUCTION_FILTERS: AuctionFilters = {
  query: "",
  sort: DEFAULT_AUCTION_SORT,
  colSort: null,
  colDir: "desc",
  qualities: [],
  minGold: null,
  maxGold: null,
  minQuantity: null,
  minListings: null,
  category: null,
  subcategory: null,
  slot: null,
  itemType: null,
  minLevel: null,
  maxLevel: null,
  usable: false,
  classId: null,
  bis: null,
  bisLevel: null,
};
