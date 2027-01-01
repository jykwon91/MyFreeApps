import { HOLDINGS_MESSAGES as MSG } from "../constants/holdingsMessages";
import type { Holding } from "../types/investments/holding";

/** What a holding is called on screen: its ticker, else its name. */
export function holdingLabel(holding: Holding): string {
  return holding.ticker_symbol ?? holding.name ?? MSG.unnamed;
}
