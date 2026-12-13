import type { StandingAsk } from "./standingAsk";
import type { VendorOffer } from "./vendorOffer";

export interface VendorItem {
  /** What the game files ask, in copper (before any reputation discount). */
  price: number;
  /** A standing Classic put on the item that the Forever files don't. */
  classicAsk: StandingAsk | null;
  offers: VendorOffer[];
}
