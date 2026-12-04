import type { AuctionFilterGroup } from "./auctionFilterGroup";

/** A filter that is on, as the chip under the search names it. */
export interface ActiveAuctionFilter {
  group: AuctionFilterGroup;
  label: string;
}
