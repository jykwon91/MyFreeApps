import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";

export const PRICE_COLUMNS = ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"];
const HOUR_MS = 3_600_000;
/** Snapshot times relative to the clock the tests run on: a fixed date goes over the 12 hour "out of date" line as the day passes. */
export const EARLY = new Date(Date.now() - 3 * HOUR_MS).toISOString();
/** A snapshot time that many hours before the clock now: a test that runs long on a fake clock still sees the age it asked for. */
export function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * HOUR_MS).toISOString();
}
export const LATER = new Date(Date.now() - 1 * HOUR_MS).toISOString();

/** One house's answer: [item id, market value in copper, name] per item. */
export function priceList(rows: readonly [number, number, string][], updatedAt: string = hoursAgo(3), faction: PriceFaction = "alliance"): PriceListResponse {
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
