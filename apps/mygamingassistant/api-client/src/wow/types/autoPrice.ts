import type { DerivedPrice } from "./derivedPrice";

/** A price nobody typed: the auction-house price (Blizzard's listings), else one worked out from other prices. */
export type AutoPrice = { copper: number; from: "auction" } | DerivedPrice;
