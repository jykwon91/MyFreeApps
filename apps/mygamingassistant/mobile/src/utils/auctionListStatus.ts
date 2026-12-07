import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";
import type { AuctionListStatus } from "../types/AuctionListStatus";

interface AuctionListStatusInput {
  prices: LoadStatus;
  /** Whether the house has any prices at all, once they are in. */
  hasPrices: boolean;
  /** Whether the search or filters need the icon map (the quality filter and the quality sort do: the quality is in it). */
  needsIcons: boolean;
  icons: "loading" | "ready" | "error";
}

/**
 * What the list shows. A list that needs the icon map is held at its loading outline until the map is in, never shown unfiltered
 * or unsorted, and says so with a retry if the map can't load.
 */
export function auctionListStatus({ prices, hasPrices, needsIcons, icons }: AuctionListStatusInput): AuctionListStatus {
  if (prices === LOAD_STATUS.error) return "pricesError";
  if (prices !== LOAD_STATUS.ready) return "loading";
  if (!hasPrices) return "noPrices";
  if (!needsIcons || icons === "ready") return "ready";
  return icons === "error" ? "qualitiesError" : "loading";
}
