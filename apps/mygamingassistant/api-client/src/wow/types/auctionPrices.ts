import type { AuctionPrice } from "./auctionPrice";
import type { PriceFaction } from "./priceFaction";
import type { PriceServer } from "./priceServer";

/** One auction house's US prices (a server's house for one faction), ready to look up. */
export interface AuctionPrices {
  server: PriceServer;
  faction: PriceFaction;
  /** ISO time of Blizzard's snapshot of this house; null when there are no prices yet. */
  sourceUpdatedAt: string | null;
  byId: ReadonlyMap<number, AuctionPrice>;
  /** Lower-cased name. For data that names items but has no ids (the gold farms' cloth and leather). */
  byName: ReadonlyMap<string, AuctionPrice>;
}
