import { AUCTION_LOAD_COPY } from "../../data/auctionHouse/auctionFilterLabels";
import { LOAD_STATUS } from "../../data/loadStatus";
import type { AuctionDataFailure } from "../../types/auctionHouse/auctionDataFailure";
import type { AuctionFilters } from "../../types/auctionHouse/auctionFilters";
import type { AuctionGearData } from "../../types/auctionHouse/auctionGearData";
import { categoryFilterActive, gearFilterActive } from "./auctionActiveFilters";

/**
 * The first data a filter that is on needs and could not load, in the order the list checks them: the gear list, the top picks,
 * then the item categories. Null when nothing that is needed has failed. Pure.
 */
export function auctionDataFailure(filters: AuctionFilters, data: Pick<AuctionGearData, "gear" | "bis" | "categories">): AuctionDataFailure | null {
  const { gear, bis, categories } = data;
  if (gearFilterActive(filters) && gear.status === LOAD_STATUS.error) return { message: AUCTION_LOAD_COPY.gearError, retry: gear.retry, retrying: gear.retrying };
  if (filters.bis !== null && bis.status === LOAD_STATUS.error) return { message: AUCTION_LOAD_COPY.gearError, retry: bis.retry, retrying: bis.retrying };
  if (categoryFilterActive(filters) && categories.status === LOAD_STATUS.error) {
    return { message: AUCTION_LOAD_COPY.categoryError, retry: categories.retry, retrying: categories.retrying };
  }
  return null;
}
