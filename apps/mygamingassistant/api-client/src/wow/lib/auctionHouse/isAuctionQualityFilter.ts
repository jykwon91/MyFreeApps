import { QUALITY_FILTER_OPTIONS } from "../../data/auctionHouse/auctionFilterOptions";
import type { AuctionQualityFilter } from "../../types/auctionHouse/auctionQualityFilter";

/** Whether `value` is one of the quality filters. */
export function isAuctionQualityFilter(value: string): value is AuctionQualityFilter {
  return (QUALITY_FILTER_OPTIONS as readonly string[]).includes(value);
}
