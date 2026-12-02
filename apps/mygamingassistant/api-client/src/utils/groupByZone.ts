import { UNKNOWN_ZONE_NAME, UNKNOWN_ZONE_SLUG } from "../constants/lineupOrdering";
import type { Lineup } from "../types/game";
import type { ZoneGroup } from "../types/zoneGroup";
import { compareLineups, compareZones } from "./lineupOrdering";

/** Groups lineups by target zone; the zones and the lineups within each are sorted. Doesn't change its input. */
export function groupByZone(lineups: readonly Lineup[]): ZoneGroup[] {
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
