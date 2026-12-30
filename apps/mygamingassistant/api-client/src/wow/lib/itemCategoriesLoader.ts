import { decodeItemCategories } from "./auctionHouse/decodeItemCategories";
import { getWowPlatform } from "./platform/wowPlatform";
import type { ItemCategoryIndex } from "../types/auctionHouse/itemCategoryIndex";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

// ~130 KB (~55 KB gzipped), loaded the first time the Auction house category filter is used, then shared.
async function fetchIndex(): Promise<ItemCategoryIndex> {
  return decodeItemCategories(await getWowPlatform().dataFiles.itemCategories());
}

/** The item categories, loaded once. A failed load is forgotten so the next call tries again. */
export const loadItemCategories = memoizeUntilFailure<ItemCategoryIndex>(fetchIndex);
