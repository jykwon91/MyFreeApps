import { AUCTION_PRICE_REGION_LABEL } from "../data/priceFactions";
import { noPricesYetCredit } from "../data/prices/priceCopy";
import { relativeTime } from "../lib/serverStatusTime";
import type { PriceHouse } from "../types/priceHouse";
import { pricesAreOld } from "./priceFreshness";
import { priceHouseLabel } from "./priceHouseLabel";

export interface PriceCredit {
  text: string;
  /** True when Blizzard's snapshot is past `PRICE_STALE_HOURS`: the surface adds its out-of-date warning. */
  old: boolean;
}

/**
 * "Prices from Blizzard (PvP · Alliance AH, US) · updated 3 hours ago", or that the house has no prices yet.
 * The age is Blizzard's own snapshot time, never when this app fetched.
 */
export function priceCreditText(house: PriceHouse, sourceUpdatedAt: string | null, hasPrices: boolean, now: number): PriceCredit {
  const label = priceHouseLabel(house);
  if (!hasPrices || !sourceUpdatedAt) return { text: noPricesYetCredit(label), old: false };
  return {
    text: `Prices from Blizzard (${label} AH, ${AUCTION_PRICE_REGION_LABEL}) · updated ${relativeTime(sourceUpdatedAt, now)}`,
    old: pricesAreOld(sourceUpdatedAt, now),
  };
}
