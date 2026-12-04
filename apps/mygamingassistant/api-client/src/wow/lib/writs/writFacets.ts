import { WRIT_LOCATION_UNKNOWN } from "../../data/professions/writs/writParams";
import { WRIT_NO_TURN_IN } from "../../data/professions/writs/writsCopy";
import { WRIT_TIERS } from "../../data/professions/writs/writTiers";
import { countByTier } from "../professionTiers/countByTier";
import { filterWritRows, writLocationOf } from "./filterWritRows";
import type { TierCounts } from "../../types/professionTiers/tierCounts";
import type { WritFilters } from "../../types/writs/writFilters";
import type { WritLocationOption } from "../../types/writs/writLocationOption";
import type { WritRow } from "../../types/writs/writRow";
import type { WritTier } from "../../types/writs/writTier";
import type { WritsFile } from "../../types/writs/writsFile";

/** How many writs each tier would show with the other filters applied (the tier filter itself ignored). */
export function tierCounts(rows: readonly WritRow[], filters: WritFilters): TierCounts<WritTier> {
  return countByTier(filterWritRows(rows, { ...filters, tier: null }), WRIT_TIERS, (row) => row.writ.tier);
}

/** Every recorded zone (A-Z), then "Not known yet", each with how many writs it would show for this house; the location filter itself is ignored. */
export function locationOptions(rows: readonly WritRow[], filters: WritFilters, locations: readonly string[]): WritLocationOption[] {
  const counts = new Map<string, number>();
  const everywhere: WritFilters = {
    ...filters,
    location: null,
  };
  for (const row of filterWritRows(rows, everywhere)) {
    const zone = writLocationOf(row);
    counts.set(zone, (counts.get(zone) ?? 0) + 1);
  }
  const zones = locations.filter((l) => l !== WRIT_LOCATION_UNKNOWN);
  const options = zones.map((zone) => ({ value: zone, label: zone, count: counts.get(zone) ?? 0 }));
  return [...options, { value: WRIT_LOCATION_UNKNOWN, label: WRIT_NO_TURN_IN, count: counts.get(WRIT_LOCATION_UNKNOWN) ?? 0 }];
}

/** Every zone any writ was handed in at, for any faction (A-Z), plus "unknown": the values a link's `?loc=` may name.
 * Not per house, so switching house never drops a `?loc=` from the link. */
export function knownLocations(turnIns: WritsFile["turnIns"]): string[] {
  const zones = new Set(Object.values(turnIns).flatMap((spots) => spots.map((s) => s.zone)));
  return [...[...zones].sort((a, b) => a.localeCompare(b)), WRIT_LOCATION_UNKNOWN];
}
