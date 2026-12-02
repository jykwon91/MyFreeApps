import type { Lineup } from "@mygamingassistant/api-client/types/game";
import {
  SIDE_ORDER,
  UNKNOWN_UTILITY_SORT_ORDER,
  UNKNOWN_ZONE_NAME,
  UNKNOWN_ZONE_SLUG,
  UTILITY_DISPLAY,
  ZONE_ORDER_PREFIXES,
} from "../constants/gameBoard";
import type { ZoneGroup } from "../types/ZoneGroup";

export function utilitySortOrder(slug: string | null | undefined): number {
  return (slug != null ? UTILITY_DISPLAY[slug]?.sortOrder : undefined) ?? UNKNOWN_UTILITY_SORT_ORDER;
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
  return (SIDE_ORDER[a.side ?? "any"] ?? UNKNOWN_UTILITY_SORT_ORDER) - (SIDE_ORDER[b.side ?? "any"] ?? UNKNOWN_UTILITY_SORT_ORDER);
}

/** Groups lineups by target zone; the zones and the lineups within each are sorted. */
export function groupLineupsByZone(lineups: readonly Lineup[]): ZoneGroup[] {
  const groups = new Map<string, ZoneGroup>();
  for (const lineup of lineups) {
    const zoneName = lineup.target_zone?.name ?? UNKNOWN_ZONE_NAME;
    const group = groups.get(zoneName) ?? { zoneName, zoneSlug: lineup.target_zone?.slug ?? UNKNOWN_ZONE_SLUG, lineups: [] };
    group.lineups.push(lineup);
    groups.set(zoneName, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, lineups: [...group.lineups].sort(compareLineups) }))
    .sort((a, b) => compareZones(a.zoneName, b.zoneName));
}
