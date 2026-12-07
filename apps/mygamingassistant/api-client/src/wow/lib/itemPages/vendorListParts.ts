import { FACTION_NAME } from "../../data/factionNames";
import { splitVendors } from "../../food/recipeSources";
import { VENDORS_FIRST, VENDORS_MAX } from "../../data/itemPages/itemPageConfig";
import type { VendorListParts } from "../../types/itemPages/vendorListParts";
import type { VendorSpot } from "../../types/recipeSources";
import type { PlayerFaction } from "../../types/worldMap";

/** What a vendor list draws: your vendors (your zone first), the others apart. `expanded` is "Show more" pressed. */
export function vendorListParts(vendors: readonly VendorSpot[], faction: PlayerFaction, zoneId: number | null, expanded: boolean): VendorListParts {
  const { yours, other } = splitVendors(vendors, faction, zoneId);
  const shown = yours.slice(0, expanded ? VENDORS_MAX : VENDORS_FIRST);
  const hidden = yours.length - shown.length;
  return {
    shown,
    showMore: !expanded && hidden > 0 ? Math.min(hidden, VENDORS_MAX - VENDORS_FIRST) : 0,
    notListed: expanded ? hidden : 0,
    hasLimited: shown.some((vendor) => vendor.limited),
    other,
    otherName: other.length > 0 ? FACTION_NAME[other[0].faction] : "",
    otherNoun: other.length === 1 ? "vendor" : "vendors",
  };
}
