import { formatCost, formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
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

/** "~10s total for 5 rewards", with "No total" when the crate or its cheapest bundle has no price (never a partial sum). */
export function crateTotalText(row: CrateRow): PriceText {
  if (row.total === null) return { text: CRATES_MESSAGES.noTotal, spoken: CRATES_MESSAGES.noTotal };
  return { text: `${formatCrateCost(row.total)} total for ${row.reward} rewards`, spoken: `${spokenCrateCost(row.total)} total for ${row.reward} rewards` };
}

/** "Cheapest bundle: 20 × Peacebloom ~1g 2s". */
export function crateCheapestText(row: CrateRow): PriceText {
  const { cheapest } = row;
  if (cheapest === null || cheapest.cost === null) {
    const text = `${CRATES_MESSAGES.cheapestBundle}: ${CRATES_MESSAGES.noPriceInline}`;
    return { text, spoken: text };
  }
  const label = `${CRATES_MESSAGES.cheapestBundle}: ${cheapest.bundle.count} × ${cheapest.bundle.item.name}`;
  return { text: `${label} ${formatCost(cheapest.cost)}`, spoken: `${label} ${spokenCost(cheapest.cost)}` };
}

function part(label: string, copper: number | null): PriceText {
  return copper === null
    ? { text: `${label} ${CRATES_MESSAGES.noPriceInline}`, spoken: `${label} ${CRATES_MESSAGES.noPriceInline}` }
    : { text: `${label} ${formatCost(copper)}`, spoken: `${label} ${spokenCost(copper)}` };
}

/** "Crate ~X + bundle ~Y − refund 5s", with "no price" for a missing part. */
export function crateBreakdownText(row: CrateRow): PriceText {
  const crate = part("Crate", row.cratePrice);
  const bundle = part("bundle", row.bundleCost);
  return {
    text: `${crate.text} + ${bundle.text} − refund ${formatPrice(row.refund)}`,
    spoken: `${crate.spoken}, plus ${bundle.spoken}, minus refund ${spokenPrice(row.refund)}`,
  };
}

/** What a bundle costs in the list of bundles: its price, or "No price". */
export function crateBundlePriceText(bundle: CrateBundleRow): PriceText {
  if (bundle.cost === null) return { text: CRATES_MESSAGES.noPrice, spoken: CRATES_MESSAGES.noPrice };
  return { text: formatCost(bundle.cost), spoken: spokenCost(bundle.cost) };
}
