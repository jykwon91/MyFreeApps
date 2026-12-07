import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";
import { EARLY, PRICE_COLUMNS } from "./wowPriceFixtures";

/** One auction house item: [item id, market value, cheapest, units on sale, auctions, name], prices in copper. */
type AuctionFixtureRow = readonly [number, number, number, number, number, string];

/** Item ids the icon map knows, one of each quality: 39 poor, 25 common, 727 uncommon, 720 rare, 647 epic; 999991 it doesn't know. */
export const AUCTION_ROWS: readonly AuctionFixtureRow[] = [
  [39, 5_000, 4_000, 900, 120, "Frayed Cloak"],
  [25, 120_000, 100_000, 400, 60, "Worn Shortsword"],
  [727, 250_000, 230_000, 90, 12, "Notched Blade"],
  [720, 1_500_000, 1_250_000, 12, 3, "Rare Edge"],
  [647, 90_000_000, 80_500_000, 1, 1, "Epic Maul"],
  [999_991, 700, 0, 5_000, 300, "Mystery Herb"],
];

export const BY_NAME = Object.fromEntries(AUCTION_ROWS.map(([id, , , , , name]) => [name, id]));

/** An answer of the given rows, for the PvP Alliance house unless another faction is named. */
export function auctionList(rows: readonly AuctionFixtureRow[] = AUCTION_ROWS, faction: PriceListResponse["faction"] = "alliance", updatedAt: string = EARLY): PriceListResponse {
  return {
    region: "us",
    server: "pvp",
    faction,
    source_updated_at: rows.length ? updatedAt : null,
    fetched_at: rows.length ? updatedAt : null,
    columns: PRICE_COLUMNS,
    items: rows.map(([id, market, cheapest, quantity, listings, name]) => [id, market, cheapest, quantity, listings, name]),
  };
}
