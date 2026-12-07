import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { auctionPriceTag } from "@mygamingassistant/api-client/wow/prices/auctionPriceTag";

interface AuctionPriceTagProps {
  itemId: number;
  /** How many you need. A count above 1 is priced as a total ("~48s for 4"). */
  count?: number;
}

/** "(~12s)" next to a material: its auction price. Nothing while prices load or if they failed, since the section's status line covers that. */
export default function AuctionPriceTag({ itemId, count = 1 }: AuctionPriceTagProps) {
  const { prices } = useAuctionPrices();
  if (!prices) return null;
  const { copper, suffix } = auctionPriceTag(prices, itemId, count);
  if (copper === undefined) {
    return (
      <span className="ml-2 text-xs">
        (<NoAuctionPrice />)
      </span>
    );
  }
  return (
    <span className="ml-2 text-xs text-muted-foreground tabular-nums" data-testid="auction-price">
      ({formatCost(copper)} {suffix})
    </span>
  );
}
