import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskLiveState } from "./askLiveState";
import type { AskPriceRow } from "./askPriceRow";
import type { PriceHouse } from "../priceHouse";

/**
 * `auction_prices`: the matches' market values on one US auction house (a
 * server's house for one faction), with when Blizzard listed them.
 * `none` = no prices yet, `error` = they didn't load (no credit line then:
 * nothing came back).
 */
export interface AskPricesCard {
  kind: typeof ASK_CARD.prices;
  query: string;
  state: AskLiveState;
  /** Whose auction house was asked about. */
  house: PriceHouse;
  rows: AskPriceRow[];
  total: number;
  /** ISO time of Blizzard's snapshot of that house; null when unknown. */
  sourceUpdatedAt: string | null;
  pageHref: string;
}
