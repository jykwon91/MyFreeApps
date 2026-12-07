import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { spokenCost } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import type { WritRow } from "@mygamingassistant/api-client/wow/types/writs/writRow";
import { WRITS_MESSAGES } from "../constants/wowWrits";

interface PriceText {
  text: string;
  spoken: string;
}

function part(copper: number | null): PriceText {
  return copper === null ? { text: WRITS_MESSAGES.noPrice, spoken: WRITS_MESSAGES.noPrice } : { text: formatCost(copper), spoken: spokenCost(copper) };
}

/** The total a card leads with: writ + item when both have a price, else "No total" (never a partial sum, never 0). */
export function writTotalText(row: WritRow): PriceText {
  if (row.total === null) return { text: WRITS_MESSAGES.noTotal, spoken: WRITS_MESSAGES.noTotal };
  return part(row.total);
}

/** "Writ ~5g + item ~7g 34s", with "no price" for a missing part. */
export function writBreakdownText(row: WritRow): PriceText {
  const writ = part(row.writPrice);
  const item = part(row.itemPrice);
  return { text: `Writ ${writ.text} + item ${item.text}`, spoken: `Writ ${writ.spoken} plus item ${item.spoken}` };
}
