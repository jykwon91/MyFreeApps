import type { RareFilterChip } from "../../types/rares/rareFilterChip";
import type { RareFilters } from "../../types/rares/rareFilters";

function levelLabel(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `Level ${min} to ${max}`;
  return min !== null ? `Level ${min} and up` : `Level up to ${max}`;
}

/**
 * The filters in the Filters sheet that are on, in words: the chips, the button's count and the empty
 * state all read this one list. "Fits my level" only counts once a level is set, as in `filterRares`.
 */
export function rareFilterChips(filters: RareFilters, playerLevel: number | null): RareFilterChip[] {
  const chips: RareFilterChip[] = [];
  if (filters.minLevel !== null || filters.maxLevel !== null) {
    chips.push({ key: "level", label: levelLabel(filters.minLevel, filters.maxLevel), clears: { minLevel: null, maxLevel: null } });
  }
  if (filters.fitsMyLevel && playerLevel !== null) {
    chips.push({ key: "fitsMyLevel", label: "Fits my level", clears: { fitsMyLevel: false } });
  }
  if (filters.confirmedOnly) chips.push({ key: "confirmedOnly", label: "Confirmed in Forever", clears: { confirmedOnly: false } });
  return chips;
}
