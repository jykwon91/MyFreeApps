import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";

export const PRICE_COLUMNS = ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"];
export const EARLY = "2026-12-07T09:00:00Z";
export const LATER = "2026-12-07T12:00:00Z";

/** One house's answer: [item id, market value in copper, name] per item. */
export function priceList(rows: readonly [number, number, string][], updatedAt: string = EARLY, faction: PriceFaction = "alliance"): PriceListResponse {
  return {
    region: "us",
    server: "pvp",
    faction,
    source_updated_at: rows.length ? updatedAt : null,
    fetched_at: rows.length ? updatedAt : null,
    columns: PRICE_COLUMNS,
    items: rows.map(([id, value, name]) => [id, value, value, 40, 5, name]),
  };
}

/** An answer with `count` items, as big as a real house when `count` is about 9,100 (363,642 characters measured on 2026-12-07). */
export function bigPriceList(count: number, updatedAt: string = EARLY): PriceListResponse {
  return priceList(Array.from({ length: count }, (_, index) => [index + 1, 2000 + index, "Worn Shortsword"] as [number, number, string]), updatedAt);
}
