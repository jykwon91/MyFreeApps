import NoAuctionPrice from "@/games/wow-forever/components/prices/NoAuctionPrice";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import { itemsWithNoPrice } from "@mygamingassistant/api-client/wow/prices/missingText";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";

/** "Cook ~24c · Buy ~1s 10c" under a pick. The detail page breaks it down. */
export default function FoodPriceLine({ food }: { food: FoodRecord }) {
  const { prices } = useAuctionPrices();
  if (!prices) return null;
  const cook = materialsCost(food.reagents, prices);
  const buy = auctionCopper(prices, food.id);
  const cookPriced = food.reagents.length > 0 && cook.missing.length < food.reagents.length;
  const left = cook.missing.length;
  const leftText = left ? ` + ${itemsWithNoPrice(left)}` : "";
  return (
    <p className="text-xs text-muted-foreground tabular-nums" data-testid="food-price-line">
      Cook {cookPriced ? `${formatCost(cook.total)}${leftText}` : <NoAuctionPrice />} · Buy{" "}
      {buy === undefined ? <NoAuctionPrice /> : formatCost(buy)}
    </p>
  );
}
