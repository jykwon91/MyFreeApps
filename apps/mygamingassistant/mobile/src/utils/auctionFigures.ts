import { formatCount } from "@mygamingassistant/api-client/wow/lib/character/formatCount";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import { priceOrDash } from "@mygamingassistant/api-client/wow/prices/auctionFormat";
import { spokenPrice } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import type { AuctionPrice } from "@mygamingassistant/api-client/wow/types/auctionPrice";
import { AUCTION_MESSAGES } from "../constants/wowAuctionHouse";
import type { AuctionFigure } from "../types/AuctionFigure";

/** An item's three figures as they show and as a screen reader says them ("1 gold 20 silver", never "1 g 20 s"). A cheapest of 0 is unknown, not free. */
export function auctionFigures(item: AuctionPrice): { marketValue: AuctionFigure; cheapest: AuctionFigure; onSale: AuctionFigure } {
  const cheapest = item.minBuyout > 0 ? item.minBuyout : null;
  const onSale = `${formatWhole(item.quantity)} on sale in ${formatCount(item.listings, "auction", "auctions")}`;
  return {
    marketValue: { text: priceOrDash(item.marketValue), spoken: spokenPrice(item.marketValue) },
    cheapest: { text: priceOrDash(cheapest), spoken: cheapest === null ? AUCTION_MESSAGES.noFigure : spokenPrice(cheapest) },
    onSale: { text: onSale, spoken: onSale },
  };
}
