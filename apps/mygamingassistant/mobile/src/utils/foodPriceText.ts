import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import { itemsWithNoPrice } from "@mygamingassistant/api-client/wow/prices/missingText";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { FOOD_MESSAGES } from "../constants/wowFood";
import type { PriceText } from "../types/PriceText";
import { priceParts } from "./priceParts";
import { auctionPriceText } from "./priceText";

const NONE: PriceText = priceParts(undefined);

const cost = (copper: number): PriceText => priceParts(copper);

/** "Cook ~24c + 1 item with no auction price · Buy ~1s 10c": one line under a pick, in words a screen reader can say. */
export function foodPriceLine(food: FoodRecord, prices: AuctionPrices): PriceText {
  const ingredients = materialsCost(food.reagents, prices);
  const buy = auctionCopper(prices, food.id);
  const isCookPriced = food.reagents.length > 0 && ingredients.missing.length < food.reagents.length;
  const left = ingredients.missing.length > 0 ? ` + ${itemsWithNoPrice(ingredients.missing.length)}` : "";
  const cook = isCookPriced ? cost(ingredients.total) : NONE;
  const buyText = buy === undefined ? NONE : cost(buy);
  return {
    text: `${FOOD_MESSAGES.cook} ${cook.text}${isCookPriced ? left : ""} · ${FOOD_MESSAGES.buy} ${buyText.text}`,
    spoken: `${FOOD_MESSAGES.cook} ${cook.spoken}${isCookPriced ? left : ""}, ${FOOD_MESSAGES.buy} ${buyText.spoken}`,
  };
}

/** The auction line under a Food or Drink option: "Auction house ~98c", or "No auction price" when it isn't listed. */
export function restoreAuctionText(copper: number | undefined): PriceText {
  if (copper === undefined) return NONE;
  const price = auctionPriceText(copper);
  return { text: `${FOOD_MESSAGES.auctionHouse} ${price.text}`, spoken: `${FOOD_MESSAGES.auctionHouse} ${price.spoken}` };
}
