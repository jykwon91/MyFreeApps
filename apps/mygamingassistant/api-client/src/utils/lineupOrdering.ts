import { SIDE_ORDER, UNKNOWN_SORT_ORDER, ZONE_ORDER_PREFIXES } from "../constants/lineupOrdering";
import { UTILITY_LABELS } from "../constants/utilityLabels";
import type { Lineup } from "../types/game";

export function utilitySortOrder(slug: string | null | undefined): number {
  return (slug != null ? UTILITY_LABELS[slug]?.sortOrder : undefined) ?? UNKNOWN_SORT_ORDER;
}

function zoneRank(zoneName: string): number {
  const lower = zoneName.toLowerCase();
  const index = ZONE_ORDER_PREFIXES.findIndex((prefix) => lower.startsWith(prefix));
  return index === -1 ? ZONE_ORDER_PREFIXES.length : index;
}

/** A Site, then B Site, then Mid, then everything else alphabetically. */
export function compareZones(a: string, b: string): number {
  return zoneRank(a) - zoneRank(b) || a.localeCompare(b);
}

/** Within a zone: by utility type, then by side (first side, second side, both). */
export function compareLineups(a: Lineup, b: Lineup): number {
  const byUtility = utilitySortOrder(a.utility_type?.slug) - utilitySortOrder(b.utility_type?.slug);
  if (byUtility !== 0) return byUtility;
  return (SIDE_ORDER[a.side ?? "any"] ?? UNKNOWN_SORT_ORDER) - (SIDE_ORDER[b.side ?? "any"] ?? UNKNOWN_SORT_ORDER);
}
