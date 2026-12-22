import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { MAP_PARAM, NPC_PARAM, TO_PARAM } from "@mygamingassistant/api-client/wow/data/worldMap/mapUrlParams";
import { useFactionOverride } from "@mygamingassistant/api-client/wow/hooks/useFactionOverride";
import { useFindFilters } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import { useMapLayers } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import { useMapSearch } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import { usePlayerSettings, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useTrip } from "@mygamingassistant/api-client/wow/hooks/useTrip";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import type { MapView, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { viewedMapId } from "@mygamingassistant/api-client/wow/worldMap/viewedMap";
import { buildWorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import { zoneToWorld } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAP_POI_PARAM, MAP_VIEW, MAP_VIEW_PARAM } from "../constants/wowMap";
import type { CreatureIndex } from "../types/CreatureIndex";
import type { MapTab } from "../types/MapTab";
import { mapLinkTarget } from "../utils/mapLinkTarget";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";

function isMapTab(value: string | null): value is MapTab {
  return value === MAP_VIEW.map || value === MAP_VIEW.list;
}

/**
 * The World Map screen's state: the player's settings (with a `?faction=` link's faction over them), the open tab,
 * the map on screen and the place picked, all in the address and changed in place, so Back leaves the screen rather
 * than walking through every pan. A link's `?npc=` / `?to=` is shown once: its NPC picked (an NPC not among the
 * services and quest givers waits for the NPC index), or its place fitted.
 */
export function useWorldMapScreen(data: WorldMapData, creatures: CreatureIndex): WorldMapScreenState {
  const [params, setParams] = useWowSearchParams();
  const [savedSettings, updateSettings] = usePlayerSettings();
  const factionOverride = useFactionOverride();
  const overrideFaction = factionOverride.faction;
  const settings = useMemo<PlayerSettings>(
    () => (overrideFaction ? { ...savedSettings, faction: overrideFaction } : savedSettings),
    [savedSettings, overrideFaction],
  );
  const find = useFindFilters();
  const mapLayers = useMapLayers();
  const trip = useTrip();
  const places = useMemo(() => buildPlaces(data), [data]);
  const [fit, setFit] = useState<MapFit | null>(null);
  // A link's fit is used once, when its map is first on screen.
  const [isLinkFitUsed, setLinkFitUsed] = useState(false);

  const requestedView = params.get(MAP_VIEW_PARAM);
  const linked = params.has(MAP_PARAM) || params.has(NPC_PARAM) || params.has(TO_PARAM);
  let tab: MapTab = linked ? MAP_VIEW.map : MAP_VIEW.list;
  if (isMapTab(requestedView)) tab = requestedView;
  const mapId = viewedMapId(data, settings.zoneId, Number(params.get(MAP_PARAM) ?? Number.NaN));
  const map = data.maps.get(mapId) as MapView;
  const poiParam = params.get(MAP_POI_PARAM);
  const selectedPoiId = poiParam !== null && data.poiById.has(poiParam) ? poiParam : null;
  const { findFilterId, showAllClasses, includeOtherFaction } = find.filters;

  const model = useMemo(
    () =>
      buildWorldMapModel(data, {
        faction: settings.faction,
        classId: settings.classId,
        zoneId: settings.zoneId,
        level: settings.level,
        position: settings.position,
        findFilterId,
        showAllClasses,
        includeOtherFaction,
        selectedPoiId,
      }),
    [data, settings, findFilterId, showAllClasses, includeOtherFaction, selectedPoiId],
  );

  const patch = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (prev) => {
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) prev.delete(key);
            else prev.set(key, value);
          }
          return prev;
        },
        { replace: true },
      ),
    [setParams],
  );

  const openMap = useCallback((id: number) => patch({ [MAP_PARAM]: String(id), [MAP_VIEW_PARAM]: MAP_VIEW.map }), [patch]);
  const setTab = useCallback((next: MapTab) => patch({ [MAP_VIEW_PARAM]: next }), [patch]);

  const select = useCallback(
    (poiId: string) => {
      const poi = data.poiById.get(poiId);
      const zone = poi && data.zoneById.get(poi.zone);
      if (!poi || !zone) return;
      const onMap = data.maps.has(poi.zone);
      patch({ [MAP_POI_PARAM]: poiId, [MAP_VIEW_PARAM]: MAP_VIEW.map, ...(onMap ? { [MAP_PARAM]: String(poi.zone) } : {}) });
      if (onMap) setFit({ mapId: poi.zone, points: [zoneToWorld(zone, poi.x, poi.y)], nonce: Date.now() });
    },
    [data, patch],
  );
  const clearSelection = useCallback(() => patch({ [MAP_POI_PARAM]: null }), [patch]);
  const showList = useCallback(() => patch({ [MAP_VIEW_PARAM]: MAP_VIEW.list }), [patch]);

  const mapSearch = useMapSearch({ data, faction: settings.faction, player: model?.player ?? null, goTo: openMap });
  const { clearFit: clearSearchFit } = mapSearch;
  const clearFit = useCallback(() => {
    setFit(null);
    setLinkFitUsed(true);
    clearSearchFit();
  }, [clearSearchFit]);

  // A link's destination, shown once when the screen opens: an NPC is picked, a place or spot is fitted.
  const { faction } = settings;
  const npcIndexSettled = creatures.status === LOAD_STATUS.ready || creatures.status === LOAD_STATUS.error;
  const link = useMemo(() => (trip.to ? mapLinkTarget(trip.to, data, places, faction, npcIndexSettled) : null), [trip.to, data, places, faction, npcIndexSettled]);
  const linkPicked = useRef(false);
  const { request: requestNpcIndex } = creatures;
  useEffect(() => {
    if (link?.kind === "waiting" && creatures.status === null) requestNpcIndex();
    if (link?.kind !== "npc" || linkPicked.current) return;
    linkPicked.current = true;
    patch({ [MAP_POI_PARAM]: link.poi.id, [MAP_VIEW_PARAM]: MAP_VIEW.map, ...(link.fit ? { [MAP_PARAM]: String(link.fit.mapId) } : {}) });
  }, [link, creatures.status, requestNpcIndex, patch]);
  const linkFit = !isLinkFitUsed && link && (link.kind === "npc" || link.kind === "place") ? link.fit : null;
  const fitTo = useCallback(
    (next: MapFit) => {
      openMap(next.mapId);
      setFit(next);
    },
    [openMap],
  );
  // A place link opens its map; the fit then waits for it.
  const linkMapId = link?.kind === "place" ? link.fit.mapId : null;
  const linkMapOpened = useRef(false);
  useEffect(() => {
    if (linkMapId === null || linkMapOpened.current) return;
    linkMapOpened.current = true;
    patch({ [MAP_PARAM]: String(linkMapId), [MAP_VIEW_PARAM]: MAP_VIEW.map });
  }, [linkMapId, patch]);

  function changeSettings(change: Partial<PlayerSettings>) {
    updateSettings(change);
    if (change.faction !== undefined) factionOverride.clear();
  }

  return {
    settings,
    changeSettings,
    places,
    model,
    tab,
    setTab,
    map,
    openMap,
    selectedPoiId,
    select,
    clearSelection,
    showList,
    fit: fit ?? mapSearch.fit ?? linkFit,
    fitTo,
    clearFit,
    find,
    mapLayers,
    mapSearch,
    linkMissing: link?.kind === "missing",
    linkPin: link?.kind === "place" ? link.pin : null,
  };
}
