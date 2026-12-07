import { noPricesText } from "../auctionHouse/auctionFilterLabels";

/** Added after the credit line once the snapshot is older than `PRICE_STALE_HOURS`. */
export const PRICES_OUT_OF_DATE_TEXT = "these may be out of date";

const FILL_IN_TEXT = "They come from Blizzard's auction house and fill in within a few hours.";

/** A price that isn't known, inside a sentence ("Writ no price + item ~7g"). */
export const NO_PRICE_TEXT = "no price";

/** What a priced section says when the prices don't load: "Couldn't load prices — showing writs without prices." */
export function couldntLoadPricesText(withoutPrices: string): string {
  return `Couldn't load prices — ${withoutPrices}.`;
}

/** The credit line of a house with no prices yet. */
export function noPricesYetCredit(houseLabel: string): string {
  return `${noPricesText(houseLabel)} ${FILL_IN_TEXT}`;
}

/** What a material's price is for: each, or the total for a count above 1 ("~48s for 4"). */
export function priceTagSuffix(count: number): string {
  return count > 1 ? `for ${count}` : "each";
}
