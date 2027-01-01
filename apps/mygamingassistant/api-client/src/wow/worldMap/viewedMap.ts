import type { MapView, WorldMapData } from "../types/worldMap";

/**
 * The map on screen: the one the address asks for, else the player's zone, else the world map. Browsing only
 * changes the address — never the player's saved zone or position.
 */
export function viewedMapId(data: WorldMapData, playerZoneId: number | null, requested: number): number {
  if (data.maps.has(requested)) return requested;
  if (playerZoneId !== null && data.maps.has(playerZoneId)) return playerZoneId;
  return data.worldMapId;
}

/** `viewedMapId`'s map. The world map is always in the data, so a missing one is broken data, not a state to show. */
export function viewedMap(data: WorldMapData, playerZoneId: number | null, requested: number): MapView {
  const map = data.maps.get(viewedMapId(data, playerZoneId, requested));
  if (!map) throw new Error(`World Map data has no map ${data.worldMapId} (the world)`);
  return map;
}
