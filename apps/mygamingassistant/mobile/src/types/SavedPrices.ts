import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";

/** One auction house's price answer as last received, kept on the phone so prices show without a connection. */
export interface SavedPrices {
  version: number;
  /** The app build that saved it: another build may read an answer differently, so a different one is nothing. */
  build: string;
  /** When this snapshot first arrived, in ms. */
  savedAt: number;
  response: PriceListResponse;
}
