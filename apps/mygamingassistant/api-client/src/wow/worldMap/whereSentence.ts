import type { WorldMapData } from "../types/worldMap";
import { formatCoord } from "./geometry";
import { nearestTown, placeLabel, type Place } from "./places";

/** Where the page thinks you are, in words. `approximate`: the spot is a town's centre, not coordinates read off the game. */
export function whereSentence(
  data: WorldMapData,
  places: readonly Place[],
  zoneId: number | null,
  position: { x: number; y: number } | null,
  approximate: boolean,
): string {
  const zone = zoneId === null ? undefined : data.zoneById.get(zoneId);
  if (!zone) return "Not set yet — type where you are, or pick your zone.";
  if (!position) return `You're in ${zone.name} — measuring from the middle of the map.`;
  const town = nearestTown(places, zone.id, position.x, position.y);
  const coords = `${formatCoord(position.x)}, ${formatCoord(position.y)} on the ${zone.name} map`;
  if (approximate && town) return `You're around ${placeLabel(town)} (the middle of town).`;
  if (town) return `You're near ${placeLabel(town)} · ${coords}.`;
  return `You're at ${coords}.`;
}
