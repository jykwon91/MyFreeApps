import { formatPrice } from "../crafting/matPrices";

/** What a missing figure shows. */
export const NO_FIGURE = "—";

/** Exact copper as "1g 20s 5c"; a missing figure is a dash. */
export function priceOrDash(copper: number | null): string {
  return copper === null ? NO_FIGURE : formatPrice(copper);
}

function auctionsText(listings: number): string {
  return `${listings.toLocaleString("en-US")} ${listings === 1 ? "auction" : "auctions"}`;
}

/** "23,980 in 910 auctions", "1 in 1 auction". */
export function onSaleText(quantity: number, listings: number): string {
  return `${quantity.toLocaleString("en-US")} in ${auctionsText(listings)}`;
}

/** "23,980 on sale in 910 auctions": the same figures as a sentence that stands alone. */
export function onSaleSentence(quantity: number, listings: number): string {
  return `${quantity.toLocaleString("en-US")} on sale in ${auctionsText(listings)}`;
}

export function itemLabel(name: string, itemId: number): string {
  return name || `Item ${itemId}`;
}
