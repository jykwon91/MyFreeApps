import { ZONE_LEVEL_SLACK } from "../data/professions/gathering/gatheringConfig";

/** The zone's lowest mobs are more than `ZONE_LEVEL_SLACK` levels above you. Unknown levels, or no level set, are never "above". */
export function zoneAboveYou(levels: readonly [number, number] | null, level: number | null): boolean {
  return level !== null && levels !== null && levels[0] > level + ZONE_LEVEL_SLACK;
}
