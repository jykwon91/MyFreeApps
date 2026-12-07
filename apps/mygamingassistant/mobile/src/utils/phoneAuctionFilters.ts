import { NO_AUCTION_FILTERS } from "@mygamingassistant/api-client/wow/data/auctionHouse/noAuctionFilters";
import { DEFAULT_PLAYER_SETTINGS } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { describeActiveFilters, removalPatch } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionActiveFilters";
import type { AuctionFilterContext } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilterContext";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import type { AuctionFilterChip } from "../types/AuctionFilterChip";

/**
 * The filters the phone's Auction house has: the search, order, quality, price, units on sale and auctions. The rest (categories,
 * gear, top picks, the column sort) wait on data the phone doesn't carry, so a link that names them (`?slot=head`) must not show,
 * count or word them: this is the one rule the list, the chips, the button's count and the empty message all read through.
 */
export function phoneAuctionFilters(filters: AuctionFilters): AuctionFilters {
  const { query, sort, qualities, minGold, maxGold, minQuantity, minListings } = filters;
  return { ...NO_AUCTION_FILTERS, query, sort, qualities, minGold, maxGold, minQuantity, minListings };
}

/** What the filters look things up in: only the item's quality, from the icon map. Gear, category and top-pick data never apply on the phone. */
export function phoneAuctionContext(qualityOf: (itemId: number) => ItemQuality | null): AuctionFilterContext {
  // The class only says who "usable" means: that filter is never on here.
  return { qualityOf, gear: null, categories: null, bisPicks: null, classId: DEFAULT_PLAYER_SETTINGS.classId };
}

/** The filters that are on, one chip each, in the order the sheet shows them. */
export function auctionFilterChips(filters: AuctionFilters): AuctionFilterChip[] {
  return describeActiveFilters(phoneAuctionFilters(filters), "", null, { level: 0, label: "" }).map(({ group, label }) => ({ kind: group, value: group, label }));
}

/** What turns a chip's filter off. */
export function withoutAuctionFilter(chip: AuctionFilterChip): Partial<AuctionFilters> {
  return removalPatch(chip.kind);
}
