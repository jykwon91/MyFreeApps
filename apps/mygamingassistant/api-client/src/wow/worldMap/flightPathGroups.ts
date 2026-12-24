import { DIRECTIONS_COPY } from "../data/worldMap/directionsCopy";
import type { FlightNode, WorldMapData } from "../types/worldMap";

export interface FlightZoneGroup {
  zoneName: string;
  nodes: FlightNode[];
}

export interface FlightContinentGroup {
  continent: number;
  name: string;
  zones: FlightZoneGroup[];
  ids: number[];
}

/** "Thelsamar, Loch Modan" → "Thelsamar" (the zone is the group's heading). */
export function flightPlaceName(node: FlightNode): string {
  return node.name.replace(/, [^,]+$/, "");
}

/** The flight masters by continent, then zone, each in name order: the list the player ticks the ones they've found from. */
export function groupFlightNodes(nodes: readonly FlightNode[], data: WorldMapData): FlightContinentGroup[] {
  const continents = new Map<number, Map<string, FlightNode[]>>();
  for (const node of nodes) {
    const zoneName = data.zoneById.get(node.zone)?.name ?? DIRECTIONS_COPY.otherZone;
    const zones = continents.get(node.continent) ?? new Map<string, FlightNode[]>();
    zones.set(zoneName, [...(zones.get(zoneName) ?? []), node]);
    continents.set(node.continent, zones);
  }
  return [...continents]
    .map(([continent, zones]) => ({
      continent,
      name: data.continentNames.get(continent) ?? DIRECTIONS_COPY.otherZone,
      zones: [...zones]
        .map(([zoneName, list]) => ({ zoneName, nodes: list.sort((a, b) => a.name.localeCompare(b.name)) }))
        .sort((a, b) => a.zoneName.localeCompare(b.zoneName)),
      ids: [...zones.values()].flat().map((n) => n.id),
    }))
    .sort((a, b) => a.continent - b.continent);
}
