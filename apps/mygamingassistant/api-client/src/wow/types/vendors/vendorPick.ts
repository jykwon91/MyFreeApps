import type { AuctionUpgrade } from "../auctionHouse/auctionUpgrade";
import type { ClientItem } from "../clientItem";
import type { GearSlotGroup } from "../gearSlotGroup";
import type { StandingAsk } from "./standingAsk";
import type { VendorOffer } from "./vendorOffer";

/** One item worth buying, with the vendors that sell it on the same terms. */
export interface VendorPick {
  item: ClientItem;
  group: GearSlotGroup;
  score: number;
  /** Percent of the best item we know of for this slot at this level; 100 = nothing beats it. */
  pctOfBest: number;
  price: number;
  /** The terms (the same at every vendor listed). */
  offer: VendorOffer;
  offers: VendorOffer[];
  /** Against what the selected character wears; null with no character to compare. */
  upgrade: AuctionUpgrade | null;
  classicAsk: StandingAsk | null;
}
