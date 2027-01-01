import { essencePartner, LESSER_PER_GREATER, type EnteredPrices } from "./matPrices";
import type { PriceItem } from "./priceItems";
import type { AuctionPrices } from "../types/auctionPrices";
import type { AutoPrice } from "../types/autoPrice";

/** You typed a price for this material. */
export function isOverridden(overrides: EnteredPrices, item: PriceItem): boolean {
  return overrides[String(item.id)] !== undefined;
}

/** "Priced 11 of 18 automatically · 1 set by you", counted over what the default route needs. */
export function priceSummaryText(
  auction: AuctionPrices | null,
  autoPrices: ReadonlyMap<number, AutoPrice>,
  overrides: EnteredPrices,
  main: readonly PriceItem[],
): string {
  const own = main.filter((i) => isOverridden(overrides, i)).length;
  const ownText = own ? ` · ${own} set by you` : "";
  if (!auction) return `Auction prices not loaded${ownText}`;
  const priced = main.filter((i) => autoPrices.has(i.id)).length;
  return `Priced ${priced} of ${main.length} automatically${ownText}`;
}

/** "3 make 1 Greater Astral Essence" under an essence, since a price for either half counts for both. */
export function essenceHint(item: PriceItem, names: ReadonlyMap<number, string>): string | undefined {
  const partner = essencePartner(item.id);
  const other = partner ? names.get(partner.id) : undefined;
  if (!partner || !other) return undefined;
  if (partner.perThis < 1) return `${LESSER_PER_GREATER} make 1 ${other}`;
  return `Splits into ${LESSER_PER_GREATER} ${other}`;
}
