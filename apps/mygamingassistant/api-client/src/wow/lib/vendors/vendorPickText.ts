import { VENDOR_TEXT } from "../../data/vendors/vendorPageConfig";
import type { VendorPick } from "../../types/vendors/vendorPick";
import type { VendorView } from "../../types/vendors/vendorView";
import { verdictText } from "../itemCompare/verdictText";
import { priceText } from "../recipeVendors/vendorText";

/** Why a pick is worth buying: its words, and the worn item they compare it with when that is what they say. */
export interface VendorWhy {
  text: string;
  over: { itemId: number; name: string } | null;
}

/** Against what you wear, else against the best item for the slot. */
export function vendorWhy({ upgrade, pctOfBest, group }: Pick<VendorPick, "upgrade" | "pctOfBest" | "group">): VendorWhy {
  if (upgrade?.kind === "needs-skill") return { text: upgrade.needs, over: null };
  if (upgrade?.kind === "verdict" && upgrade.verdict) {
    return { text: `${verdictText(upgrade.verdict)} over your`, over: { itemId: upgrade.equippedItemId, name: upgrade.equippedName } };
  }
  if (upgrade?.kind === "slot-empty") return { text: `${group.label}: you have nothing there`, over: null };
  return { text: pctOfBest >= 100 ? VENDOR_TEXT.bestThere : VENDOR_TEXT.pctOfBest(pctOfBest, group.label), over: null };
}

/** "1g 50s", or why there is none. */
export function vendorPriceText(price: number): string {
  return price > 0 ? (priceText(price) ?? "") : VENDOR_TEXT.noPrice;
}

/** "9 items at 4 vendors · 85 weaker items not listed". */
export function vendorCountText(view: Pick<VendorView, "itemCount" | "vendorCount" | "hiddenCount">): string {
  const items = `${view.itemCount} ${view.itemCount === 1 ? "item" : "items"}`;
  const vendors = `${view.vendorCount} ${view.vendorCount === 1 ? "vendor" : "vendors"}`;
  const hidden = view.hiddenCount > 0 ? ` · ${view.hiddenCount} weaker ${view.hiddenCount === 1 ? "item" : "items"} not listed` : "";
  return `${items} at ${vendors}${hidden}`;
}

/** What the page says when no vendor has anything to show. */
export function vendorEmptyText(view: Pick<VendorView, "hiddenCount">): string {
  return view.hiddenCount > 0 ? VENDOR_TEXT.none : VENDOR_TEXT.noneAll;
}
