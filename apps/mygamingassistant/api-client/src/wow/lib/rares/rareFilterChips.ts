import { levelRangeLabel } from "../filters/levelRangeLabel";
import { orderedRange } from "../filters/orderedRange";
import type { RareFilterChip } from "../../types/rares/rareFilterChip";
import type { RareFilters } from "../../types/rares/rareFilters";

/**
 * The filters in the Filters sheet that are on, in words: the chips, the button's count and the empty
 * state all read this one list. "Fits my level" only counts once a level is set, as in `filterRares`.
 */
export function rareFilterChips(filters: RareFilters, playerLevel: number | null): RareFilterChip[] {
  const chips: RareFilterChip[] = [];
  const { low, high } = orderedRange(filters.minLevel, filters.maxLevel);
  if (low !== null || high !== null) {
    chips.push({ key: "level", label: levelRangeLabel(low, high), clears: { minLevel: null, maxLevel: null } });
  }
  if (filters.fitsMyLevel && playerLevel !== null) {
    chips.push({ key: "fitsMyLevel", label: "Fits my level", clears: { fitsMyLevel: false } });
  }
  if (filters.confirmedOnly) chips.push({ key: "confirmedOnly", label: "Confirmed in Forever", clears: { confirmedOnly: false } });
  return chips;
}
