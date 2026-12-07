import { orderedRange } from "../filters/orderedRange";
import { RARE_FIT_LEVELS_ABOVE, RARE_FIT_LEVELS_BELOW } from "../../data/rares/raresConfig";
import type { Rare } from "../../types/rares/rare";
import type { RareFilters } from "../../types/rares/rareFilters";

/** Whether a rare's level range comes near `level`: down to RARE_FIT_LEVELS_BELOW under, up to RARE_FIT_LEVELS_ABOVE over. */
export function fitsLevel(rare: Rare, level: number): boolean {
  if (rare.minLevel === null || rare.maxLevel === null) return false;
  return rare.maxLevel >= level - RARE_FIT_LEVELS_BELOW && rare.minLevel <= level + RARE_FIT_LEVELS_ABOVE;
}

/**
 * The rares the filters keep, in the order given. Any level filter drops
 * rares with no level (new in Forever). "Fits my level" does nothing until
 * the player has a level.
 */
export function filterRares(rares: readonly Rare[], filters: RareFilters, playerLevel: number | null): Rare[] {
  const { zoneId, fitsMyLevel, confirmedOnly } = filters;
  const { low: minLevel, high: maxLevel } = orderedRange(filters.minLevel, filters.maxLevel);
  const fitLevel = fitsMyLevel ? playerLevel : null;
  return rares.filter((rare) => {
    if (confirmedOnly && rare.seenOn === null) return false;
    if (zoneId !== null && !rare.spawns.some((s) => s.zoneId === zoneId)) return false;
    if (minLevel !== null && (rare.maxLevel === null || rare.maxLevel < minLevel)) return false;
    if (maxLevel !== null && (rare.minLevel === null || rare.minLevel > maxLevel)) return false;
    if (fitLevel !== null && !fitsLevel(rare, fitLevel)) return false;
    return true;
  });
}
