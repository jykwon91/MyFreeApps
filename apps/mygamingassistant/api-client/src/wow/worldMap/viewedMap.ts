import type { WorldMapData } from "../types/worldMap";

/**
 * The map on screen: the one the address asks for, else the player's zone, else the world map. Browsing only
 * changes the address — never the player's saved zone or position.
 */
export function viewedMapId(data: WorldMapData, playerZoneId: number | null, requested: number): number {
  if (data.maps.has(requested)) return requested;
  if (playerZoneId !== null && data.maps.has(playerZoneId)) return playerZoneId;
  return data.worldMapId;
}
