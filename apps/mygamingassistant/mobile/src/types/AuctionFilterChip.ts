import type { AuctionFilterGroup } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilterGroup";

/** An Auction house filter that is on, as the chip names it; `kind` is the group that removes it. */
export interface AuctionFilterChip {
  kind: AuctionFilterGroup;
  value: AuctionFilterGroup;
  label: string;
}
