import { auctionGoldPerHour, formatMoney, goldPerHour, levelLabel, type GoldFarm } from "../../gold/goldFarms";
import { formatCost } from "../../crafting/matPrices";
import type { AuctionPrices } from "../../types/auctionPrices";

/** "level 40–42 Humanoid · Tanaris — Gadgetzan (52, 28)": who to kill and where, with the map coordinates. */
export function farmPlaceLine(farm: GoldFarm): string {
  const place = farm.subzone ? `${farm.zone} — ${farm.subzone}` : farm.zone;
  return `${levelLabel(farm)} ${farm.type} · ${place} (${Math.round(farm.x)}, ${Math.round(farm.y)})`;
}

/** The figure at a card's top right, and what it is worked out at. */
export function farmRate(farm: GoldFarm, skinning: boolean, prices: AuctionPrices | null): { headline: string; basis: string } {
  return {
    headline: `${formatMoney(auctionGoldPerHour(farm, skinning, prices))} an hour`,
    basis: prices ? `at auction prices · ${formatMoney(goldPerHour(farm, skinning))} if you vendor it all` : "at vendor prices",
  };
}

/** What an hour of cloth or leather fetches at the auction house: " — ~1g 70s at the auction house". */
export function auctionValueText(copper: number): string {
  return ` — ${formatCost(copper)} at the auction house`;
}
