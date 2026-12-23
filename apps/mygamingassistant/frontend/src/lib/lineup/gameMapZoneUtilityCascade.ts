import type { GameMapZoneUtilityField } from "@/types/lineup/gameMapZoneUtilityField";
import type { GameMapZoneUtilityValue } from "@/types/lineup/gameMapZoneUtilityValue";

export const EMPTY_GAME_MAP_ZONE_UTILITY: GameMapZoneUtilityValue = {
  gameId: "",
  mapId: "",
  standZoneId: "",
  targetZoneId: "",
  utilityTypeId: "",
};

const VALUE_KEY: Record<GameMapZoneUtilityField, keyof GameMapZoneUtilityValue> = {
  game: "gameId",
  map: "mapId",
  standZone: "standZoneId",
  targetZone: "targetZoneId",
  utility: "utilityTypeId",
};

/**
 * Apply one select's change. A game change invalidates the map and everything
 * under it; a map change invalidates the zones (zones are map-scoped) but keeps
 * the utility type (the utility catalog is game-wide).
 */
export function applyCascadeChange(
  value: GameMapZoneUtilityValue,
  field: GameMapZoneUtilityField,
  id: string,
): GameMapZoneUtilityValue {
  const next = { ...value, [VALUE_KEY[field]]: id };
  if (field === "game") {
    return { ...next, mapId: "", standZoneId: "", targetZoneId: "", utilityTypeId: "" };
  }
  if (field === "map") {
    return { ...next, standZoneId: "", targetZoneId: "" };
  }
  return next;
}
