import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { NO_PRICE_TEXT } from "@mygamingassistant/api-client/wow/data/prices/priceCopy";
import { CRATE_NO_TOTAL } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesCopy";
import { crateBreakdownParts } from "@mygamingassistant/api-client/wow/lib/crates/crateBreakdownParts";
import { formatCrateCost } from "@mygamingassistant/api-client/wow/lib/crates/formatCrateCost";
import { spokenCost, spokenPrice } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import type { CrateBundleRow } from "@mygamingassistant/api-client/wow/types/crates/crateBundleRow";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";
import { CRATES_MESSAGES } from "../constants/wowCrates";

interface PriceText {
  text: string;
  spoken: string;
}

/** Read aloud like `formatCrateCost` reads: a negative cost is a profit, never a minus sign. */
function spokenCrateCost(copper: number): string {
  return copper < 0 ? `${spokenCost(-copper)} profit` : spokenCost(copper);
}

/** What one reward costs, or null when the crate has no total. */
export function cratePerRewardText(row: CrateRow): PriceText | null {
  if (row.costPerReward === null) return null;
  return { text: `${formatCrateCost(row.costPerReward)} per reward`, spoken: `${spokenCrateCost(row.costPerReward)} per reward` };
}

/** "Total: ~10s for 5 rewards" (a profit reads "Total: ~2s profit for 5 rewards"), or "No total" when the crate or its cheapest bundle has no price (never a partial sum). */
export function crateTotalText(row: CrateRow): PriceText {
  if (row.total === null) return { text: CRATE_NO_TOTAL, spoken: CRATE_NO_TOTAL };
  return { text: `Total: ${formatCrateCost(row.total)} for ${row.reward} rewards`, spoken: `Total: ${spokenCrateCost(row.total)} for ${row.reward} rewards` };
}

/** "Cheapest bundle: 20 × Peacebloom ~1g 2s"; read as "20 Peacebloom", since "×" is spoken as "times". */
export function crateCheapestText(row: CrateRow): PriceText {
  const { cheapest } = row;
  if (cheapest === null || cheapest.cost === null) {
    const text = `${CRATES_MESSAGES.cheapestBundle}: ${NO_PRICE_TEXT}`;
    return { text, spoken: text };
  }
  const { count, item } = cheapest.bundle;
  return {
    text: `${CRATES_MESSAGES.cheapestBundle}: ${count} × ${item.name} ${formatCost(cheapest.cost)}`,
    spoken: `${CRATES_MESSAGES.cheapestBundle}: ${count} ${item.name}, ${spokenCost(cheapest.cost)}`,
  };
}

/** "Crate ~X + bundle ~Y − refund 5s", with "no price" for a missing part. */
export function crateBreakdownText(row: CrateRow): PriceText {
  const { crate, bundle, refund } = crateBreakdownParts(row);
  const spoken = (copper: number | null) => (copper === null ? NO_PRICE_TEXT : spokenCost(copper));
  return {
    text: `Crate ${crate} + bundle ${bundle} − refund ${refund}`,
    spoken: `Crate ${spoken(row.cratePrice)}, plus bundle ${spoken(row.bundleCost)}, minus refund ${spokenPrice(row.refund)}`,
  };
}

/** What a bundle costs in the list of bundles: its price, or "No price". */
export function crateBundlePriceText(bundle: CrateBundleRow): PriceText {
  if (bundle.cost === null) return { text: CRATES_MESSAGES.noPrice, spoken: CRATES_MESSAGES.noPrice };
  return { text: formatCost(bundle.cost), spoken: spokenCost(bundle.cost) };
}
