import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import { NO_AUCTION_PRICE_TEXT } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";

/** "24 Linen Cloth": the count and the item. */
export function shoppingLineTitle(line: ShoppingLine): string {
  return `${line.count} ${line.name}`;
}

/** What follows the item: "(~1s 20c)" or "(no auction price)", then why it is bought, when it is. Empty without prices. */
export function shoppingLineDetail(line: ShoppingLine, costOf: ((line: ShoppingLine) => number | undefined) | undefined): string {
  const cost = costOf?.(line);
  const price = costOf ? `(${cost === undefined ? NO_AUCTION_PRICE_TEXT : formatCost(cost)})` : "";
  const note = line.buyNote ? SHOPPING_TEXT.buyNote(line.buyNote).trim() : "";
  return [price, note].filter(Boolean).join(" ");
}
