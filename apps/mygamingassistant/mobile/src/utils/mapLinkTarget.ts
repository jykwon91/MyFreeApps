import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { findLinkedPoi } from "@mygamingassistant/api-client/wow/worldMap/search";
import { ENDPOINT_KIND, endpointFit, resolveEndpoint, type Endpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { MapLinkTarget } from "../types/MapLinkTarget";

/**
 * What a link's destination is on the map: an NPC (picked, its map zoomed in on), a place or spot (fitted), or
 * nothing the map has. `npcIndexSettled`: the NPC index has loaded or failed, so an NPC not found is really missing.
 */
export function mapLinkTarget(to: Endpoint, data: WorldMapData, places: readonly Place[], faction: PlayerFaction, npcIndexSettled: boolean): MapLinkTarget {
  if (to.kind === ENDPOINT_KIND.npc) {
    const poi = findLinkedPoi(to.poiId, data);
    if (!poi) return npcIndexSettled ? { kind: "missing" } : { kind: "waiting" };
    const zone = data.zoneById.get(poi.zone);
    const fit = zone && data.maps.has(poi.zone) ? { mapId: poi.zone, points: [zoneToWorld(zone, poi.x, poi.y)], nonce: 0 } : null;
    return { kind: "npc", poi, fit };
  }
  const resolved = resolveEndpoint(to, data, places, faction);
  const fit = resolved ? endpointFit(data, resolved) : null;
  if (!resolved || !fit) return { kind: "missing" };
  return { kind: "place", fit, pin: resolved.pinpoint ? { world: resolved.route.world, label: resolved.title } : null };
}
