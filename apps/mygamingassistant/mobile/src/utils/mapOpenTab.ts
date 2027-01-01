import { MAP_PARAM, NPC_PARAM, TO_PARAM } from "@mygamingassistant/api-client/wow/data/worldMap/mapUrlParams";
import { MAP_VIEW, MAP_VIEW_PARAM } from "../constants/wowMap";
import type { MapTab } from "../types/MapTab";

function isMapTab(value: string | null): value is MapTab {
  return value === MAP_VIEW.map || value === MAP_VIEW.list;
}

/** The tab the World Map opens on: the one `?view=` names, else the Map for a link to a map, NPC or place, else the List. */
export function mapOpenTab(params: URLSearchParams): MapTab {
  const requested = params.get(MAP_VIEW_PARAM);
  if (isMapTab(requested)) return requested;
  const linked = params.has(MAP_PARAM) || params.has(NPC_PARAM) || params.has(TO_PARAM);
  return linked ? MAP_VIEW.map : MAP_VIEW.list;
}
