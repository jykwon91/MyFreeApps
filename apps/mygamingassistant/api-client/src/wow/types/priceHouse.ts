import type { PriceFaction } from "./priceFaction";
import type { PriceServer } from "./priceServer";

/** One auction house: a server's house for one faction. Each house is its own market. */
export interface PriceHouse {
  server: PriceServer;
  faction: PriceFaction;
}
