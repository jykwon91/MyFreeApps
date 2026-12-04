import type { AuctionPrice } from "../auctionPrice";

/** A sort comparator over auction prices. */
export type AuctionPriceCompare = (a: AuctionPrice, b: AuctionPrice) => number;
