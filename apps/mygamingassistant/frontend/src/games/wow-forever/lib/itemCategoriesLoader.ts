import { decodeItemCategories } from "@/games/wow-forever/lib/auctionHouse/decodeItemCategories";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";
import type { ItemCategoryIndex } from "@/games/wow-forever/types/auctionHouse/itemCategoryIndex";

// ~130 KB (~55 KB gzipped), loaded the first time the Auction house category filter is used, then shared.
let pending: Promise<ItemCategoryIndex> | null = null;

async function fetchIndex(): Promise<ItemCategoryIndex> {
  return decodeItemCategories(await getWowPlatform().dataFiles.itemCategories());
}

/** The item categories, loaded once. A failed load is forgotten so the next call tries again. */
export function loadItemCategories(): Promise<ItemCategoryIndex> {
  if (!pending) {
    pending = fetchIndex().catch((error: unknown) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
