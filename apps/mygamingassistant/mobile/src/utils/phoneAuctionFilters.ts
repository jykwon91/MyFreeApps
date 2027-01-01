import { NO_AUCTION_FILTERS } from "@mygamingassistant/api-client/wow/data/auctionHouse/noAuctionFilters";
import { removalPatch } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionActiveFilters";
import type { ActiveAuctionFilter } from "@mygamingassistant/api-client/wow/types/auctionHouse/activeAuctionFilter";
import type { AuctionFilterContext } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilterContext";
import type { AuctionGearData } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionGearData";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import type { AuctionFilterChip } from "../types/AuctionFilterChip";

/**
 * The filters the phone's Auction house has: everything the website's panel has except the column sort and the upgrade sort
 * (which need a saved character's gear). A link's `?csort=` must not sort, show or count: this is the one rule the list, the
 * chips, the button's count and the empty message all read through.
 */
export function phoneAuctionFilters(filters: AuctionFilters): AuctionFilters {
  return { ...filters, colSort: NO_AUCTION_FILTERS.colSort, colDir: NO_AUCTION_FILTERS.colDir };
}

/** What the filters look things up in: the item's quality from the icon map, and the gear, category and top-pick data once each has loaded. */
export function phoneAuctionContext(qualityOf: (itemId: number) => ItemQuality | null, data: Pick<AuctionGearData, "gearById" | "categoriesIndex" | "bisPicks" | "gearClass">): AuctionFilterContext {
  return { qualityOf, gear: data.gearById, categories: data.categoriesIndex, bisPicks: data.bisPicks, classId: data.gearClass };
}

/** The filters that are on, one chip each, in the order the sheet shows them. */
export function auctionFilterChips(active: readonly ActiveAuctionFilter[]): AuctionFilterChip[] {
  return active.map(({ group, label }) => ({ kind: group, value: group, label }));
}

/** What turns a chip's filter off. */
export function withoutAuctionFilter(chip: AuctionFilterChip): Partial<AuctionFilters> {
  return removalPatch(chip.kind);
}
