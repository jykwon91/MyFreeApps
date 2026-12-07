import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { spokenCost } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import { PRICE_MESSAGES } from "../constants/wowPrices";

/** What a price shows and what a screen reader says: "~12s each" / "about 12 silver each", or "No auction price" for both when there is none (never 0). */
export function priceParts(copper: number | undefined, suffix?: string): { text: string; spoken: string } {
  if (copper === undefined) return { text: PRICE_MESSAGES.noPrice, spoken: PRICE_MESSAGES.noPrice };
  return suffix ? { text: `${formatCost(copper)} ${suffix}`, spoken: `${spokenCost(copper)} ${suffix}` } : { text: formatCost(copper), spoken: spokenCost(copper) };
}
