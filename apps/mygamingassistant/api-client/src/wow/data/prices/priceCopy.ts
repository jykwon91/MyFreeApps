import { noPricesText } from "../auctionHouse/auctionFilterLabels";

/** Added after the credit line once the snapshot is older than `PRICE_STALE_HOURS`. */
export const PRICES_OUT_OF_DATE_TEXT = "these may be out of date";

const FILL_IN_TEXT = "They come from Blizzard's auction house and fill in within a few hours.";

/** What a priced section says when the prices don't load: "Couldn't load prices — showing writs without prices." */
export function couldntLoadPricesText(withoutPrices: string): string {
  return `Couldn't load prices — ${withoutPrices}.`;
}

/** The credit line of a house with no prices yet. */
export function noPricesYetCredit(houseLabel: string): string {
  return `${noPricesText(houseLabel)} ${FILL_IN_TEXT}`;
}
