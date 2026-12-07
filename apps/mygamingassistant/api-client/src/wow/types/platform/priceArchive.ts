import type { PriceHouse } from "../priceHouse";
import type { PriceListResponse } from "../priceListResponse";

/**
 * Where an app keeps the last price answer per auction house, so prices show before the live answer lands and
 * after a failed one. The website has none (the browser's HTTP cache plays that role); the phone keeps files.
 */
export interface PriceArchive {
  /** The saved answer for the house, or null when none is saved. Never throws. */
  read: (house: PriceHouse) => PriceListResponse | null;
  /** Offered every non-empty live answer; the archive decides whether it is new enough to keep. */
  save: (house: PriceHouse, response: PriceListResponse) => void;
}
