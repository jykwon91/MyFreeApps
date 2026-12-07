import { WRIT_LOCATION_UNKNOWN } from "@mygamingassistant/api-client/wow/data/professions/writs/writParams";
import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import { WRIT_FILTER_KIND, WRITS_MESSAGES } from "../constants/wowWrits";
import type { WritFilterChip } from "../types/WritFilterChip";

/** Whether any writ has a recorded turn-in zone; the location filter means nothing until one does. */
export function hasKnownZone(locations: readonly string[]): boolean {
  return locations.some((location) => location !== WRIT_LOCATION_UNKNOWN);
}

/**
 * The filters the Writs list applies: a link's `?loc=` is dropped while no zone is known, since every writ would read "not known
 * yet" and the filter would only hide or show them all. The list, the chips, the button's count and the tier counts all read through this.
 */
export function phoneWritFilters(filters: WritFilters, locations: readonly string[]): WritFilters {
  return hasKnownZone(locations) ? filters : { ...filters, location: null };
}

/** The filters in the sheet that are on, one chip each (the tier is the main switch, not a chip). */
export function writFilterChips(filters: WritFilters, locations: readonly string[]): WritFilterChip[] {
  const { dealsOnly, location } = phoneWritFilters(filters, locations);
  const chips: WritFilterChip[] = [];
  if (dealsOnly) chips.push({ kind: WRIT_FILTER_KIND.deals, value: WRIT_FILTER_KIND.deals, label: WRITS_MESSAGES.dealsOnly });
  if (location !== null) chips.push({ kind: WRIT_FILTER_KIND.location, value: location, label: location === WRIT_LOCATION_UNKNOWN ? WRITS_MESSAGES.notKnown : location });
  return chips;
}

/** What turns a chip's filter off. */
export function withoutWritFilter(chip: WritFilterChip): Partial<WritFilters> {
  return chip.kind === WRIT_FILTER_KIND.deals ? { dealsOnly: false } : { location: null };
}
