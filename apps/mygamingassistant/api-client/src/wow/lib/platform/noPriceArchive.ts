import type { PriceArchive } from "../../types/platform/priceArchive";

/** An app that saves no prices: it reads none and keeps none. */
export const NO_PRICE_ARCHIVE: PriceArchive = {
  read: () => null,
  save: () => {},
};
