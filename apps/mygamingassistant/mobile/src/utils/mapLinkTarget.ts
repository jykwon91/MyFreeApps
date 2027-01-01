import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { LoadStatus } from "@mygamingassistant/api-client/wow/types/loadStatus";
import type { PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { findLinkedPoi } from "@mygamingassistant/api-client/wow/worldMap/search";
import { ENDPOINT_KIND, endpointFit, poiFit, resolveEndpoint, type Endpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { MapLinkTarget } from "../types/MapLinkTarget";

/**
 * What a link's destination is on the map: an NPC (picked, its map zoomed in on), a place or spot (fitted), or
 * nothing the map has. `npcIndex`: how the NPC index's load stands (null: not asked for yet); an NPC not found waits
 * for it, and is missing only once it has loaded. `onZoneId`: the link's `?m=`, whose spawn of an NPC in several zones wins.
 */
export function mapLinkTarget(
  to: Endpoint,
  data: WorldMapData,
  places: readonly Place[],
  faction: PlayerFaction,
  npcIndex: LoadStatus | null,
  onZoneId: number | null,
): MapLinkTarget {
  if (to.kind === ENDPOINT_KIND.npc) {
    const poi = findLinkedPoi(to.poiId, data, onZoneId ?? undefined);
    if (poi) return { kind: "npc", poi, fit: poiFit(data, poi) };
    if (npcIndex === LOAD_STATUS.ready) return { kind: "missing" };
    return npcIndex === LOAD_STATUS.error ? { kind: "failed" } : { kind: "waiting" };
  }
  const resolved = resolveEndpoint(to, data, places, faction);
  const fit = resolved ? endpointFit(data, resolved) : null;
  if (!resolved || !fit) return { kind: "missing" };
  return { kind: "place", fit, pin: resolved.pinpoint ? { world: resolved.route.world, label: resolved.title } : null };
}
