import { FACTION_NAME } from "../../data/itemPages/itemSourcesCopy";
import { splitVendors } from "../../food/recipeSources";
import type { VendorSpot } from "../../types/recipeSources";
import type { PlayerFaction } from "../../types/worldMap";

/** Vendors listed before "Show more". */
export const VENDORS_FIRST = 3;
/** The most vendors either list ever shows. */
export const VENDORS_MAX = 30;

export interface VendorListParts {
  /** The vendors you can buy from that are listed now. */
  shown: VendorSpot[];
  /** What "Show N more" adds; 0 when it isn't offered. */
  showMore: number;
  /** After "Show more": vendors beyond `VENDORS_MAX`, which aren't listed. */
  notListed: number;
  hasLimited: boolean;
  /** The other faction's vendors, which you can't buy from. */
  other: VendorSpot[];
  otherName: string;
  /** "vendor" or "vendors". */
  otherNoun: string;
}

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
    otherName: FACTION_NAME[other[0]?.faction ?? ""] ?? "",
    otherNoun: other.length === 1 ? "vendor" : "vendors",
  };
}
