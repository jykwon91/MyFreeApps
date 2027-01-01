import { MAP_PARAM } from "@mygamingassistant/api-client/wow/data/worldMap/mapUrlParams";
import { useFactionOverride } from "@mygamingassistant/api-client/wow/hooks/useFactionOverride";
import { useFindFilters } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import { useMapLayers } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import { useMapSearch } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import { usePlayerSettings, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useTravelSettings } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import { useTrip } from "@mygamingassistant/api-client/wow/hooks/useTrip";
import { useTripPlanner } from "@mygamingassistant/api-client/wow/hooks/useTripPlanner";
import { usePatchParams } from "./usePatchParams";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { poiFit } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { viewedMap } from "@mygamingassistant/api-client/wow/worldMap/viewedMap";
import { buildWorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAP_POI_PARAM, MAP_VIEW, MAP_VIEW_PARAM } from "../constants/wowMap";
import type { CreatureIndex } from "../types/CreatureIndex";
import type { MapLinkNote } from "../types/MapLinkNote";
import type { MapLinkTarget } from "../types/MapLinkTarget";
import type { MapTab } from "../types/MapTab";
import { mapLinkTarget } from "../utils/mapLinkTarget";
import { mapOpenTab } from "../utils/mapOpenTab";
import { newestFit } from "../utils/newestFit";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";

/** The place the shown fit zooms to when it's a pick (yours or a link's NPC), whose card the map waits for. */
function pickedFitPoiId(shown: MapFit | null, own: MapFit | null, ownPoiId: string | null, linkFit: MapFit | null, link: MapLinkTarget | null): string | null {
  if (shown !== null && shown === own) return ownPoiId;
  if (shown !== null && shown === linkFit && link?.kind === "npc") return link.poi.id;
  return null;
}

function zoneParam(value: string | null): number | null {
  const zoneId = Number(value);
  return value !== null && Number.isInteger(zoneId) ? zoneId : null;
}

function linkNoteOf(link: MapLinkTarget | null, isDismissed: boolean): MapLinkNote | null {
  if (link?.kind === "missing") return "missing";
  if (isDismissed) return null;
  if (link?.kind === "waiting") return "finding";
  return link?.kind === "failed" ? "failed" : null;
}

/**
 * The World Map screen's state: the player's settings (with a `?faction=` link's faction over them), the open tab,
 * the map on screen and the place picked, all in the address and changed in place, so Back leaves the screen rather
 * than walking through every pan. A link's `?npc=` / `?to=` is shown once: its NPC picked (an NPC not among the
 * services and quest givers waits for the NPC index), or its place fitted.
 */
export function useWorldMapScreen(data: WorldMapData, creatures: CreatureIndex): WorldMapScreenState {
  const [params] = useWowSearchParams();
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
  const travel = useTravelSettings();
  const [fit, setFit] = useState<MapFit | null>(null);
  // The place `fit` zooms to, when it's a pick: its card has to be measured before the map looks there.
  const [fitPoiId, setFitPoiId] = useState<string | null>(null);
  // A link's fit is used once, when its map is first on screen.
  const [isLinkFitUsed, setLinkFitUsed] = useState(false);
  // The user picked something, opened a map or opened directions (a link's included) before the link's NPC was found: the link no longer moves the map.
  const [isLinkDismissed, setLinkDismissed] = useState(false);

  const tab = mapOpenTab(params);
  const map = viewedMap(data, settings.zoneId, Number(params.get(MAP_PARAM) ?? Number.NaN));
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

  // Directions: the trip is in the address like the rest of the screen, so a change replaces it and Back leaves the screen.
  const planner = useTripPlanner({ data, places, faction: settings.faction, travel: travel.options, model, updateSettings, replaceHistory: true, fitLinkedTrip: false, planInBackground: true });
  const { fit: plannerFit, clearFit: clearPlannerFit } = planner;
  // A link that opens directions is done once they are: the route is what it shows, so it neither picks its NPC nor zooms to it
  // (not even after Close), and not once any directions have opened, a card's or the player's included. Set in the render the directions
  // first open in, before anything reads it.
  if (planner.directionsOpen && !isLinkDismissed) setLinkDismissed(true);

  const patch = usePatchParams();

  const openMap = useCallback(
    (id: number) => {
      setLinkDismissed(true);
      patch({ [MAP_PARAM]: String(id), [MAP_VIEW_PARAM]: MAP_VIEW.map });
    },
    [patch],
  );
  const setTab = useCallback((next: MapTab) => patch({ [MAP_VIEW_PARAM]: next }), [patch]);

  const select = useCallback(
    (poiId: string) => {
      const poi = data.poiById.get(poiId);
      if (!poi) return;
      const next = poiFit(data, poi);
      setLinkDismissed(true);
      patch({ [MAP_POI_PARAM]: poiId, [MAP_VIEW_PARAM]: MAP_VIEW.map, ...(next ? { [MAP_PARAM]: String(next.mapId) } : {}) });
      if (next) {
        setFit(next);
        setFitPoiId(poiId);
      } else {
        // Nothing to zoom to: a zoom still waiting for its map (the directions') is over, not applied to this pick later.
        clearPlannerFit();
      }
    },
    [data, patch, clearPlannerFit],
  );
  const clearSelection = useCallback(() => patch({ [MAP_POI_PARAM]: null }), [patch]);
  // Back to the list lets go of the pick, so Back (or the swipe) from the list leaves the screen.
  const showList = useCallback(() => patch({ [MAP_VIEW_PARAM]: MAP_VIEW.list, [MAP_POI_PARAM]: null }), [patch]);

  const mapSearch = useMapSearch({ data, faction: settings.faction, player: model?.player ?? null, goTo: openMap });
  const { clearFit: clearSearchFit } = mapSearch;

  // A link's destination, shown once when the screen opens: an NPC is picked, a place or spot is fitted.
  const { faction } = settings;
  // The zone the link opened (`?m=`), kept from the start: browsing other maps doesn't change which spawn it meant.
  const [linkZoneId] = useState(() => zoneParam(params.get(MAP_PARAM)));
  const link = useMemo(
    () => (trip.to ? mapLinkTarget(trip.to, data, places, faction, creatures.status, linkZoneId) : null),
    [trip.to, data, places, faction, creatures.status, linkZoneId],
  );
  const linkPicked = useRef(false);
  const { request: requestNpcIndex } = creatures;
  useEffect(() => {
    if (isLinkDismissed) return;
    if (link?.kind === "waiting" && creatures.status === null) requestNpcIndex();
    if (link?.kind !== "npc" || linkPicked.current) return;
    linkPicked.current = true;
    patch({ [MAP_POI_PARAM]: link.poi.id, [MAP_VIEW_PARAM]: MAP_VIEW.map, ...(link.fit ? { [MAP_PARAM]: String(link.fit.mapId) } : {}) });
  }, [link, isLinkDismissed, creatures.status, requestNpcIndex, patch]);
  const isLinkLive = !isLinkFitUsed && !isLinkDismissed;
  const linkFit = isLinkLive && link && (link.kind === "npc" || link.kind === "place") ? link.fit : null;
  // Zooms wait for their map to be on screen. The newest request is the one shown (ties go to the one listed first), and
  // applying one retires every older one still waiting, so a zoom asked for earlier can't land after a later one, or linger
  // and land on some other map later.
  const waitingFits = [fit, mapSearch.fit, plannerFit, linkFit];
  const shownFit = newestFit(waitingFits);
  const clearFit = useCallback(
    (applied: MapFit) => {
      const retired = (waiting: MapFit | null) => waiting !== null && waiting.nonce <= applied.nonce;
      if (retired(fit)) {
        setFit(null);
        setFitPoiId(null);
      }
      if (retired(mapSearch.fit)) clearSearchFit();
      if (retired(plannerFit)) clearPlannerFit();
      if (retired(linkFit)) setLinkFitUsed(true);
    },
    [fit, mapSearch.fit, plannerFit, clearPlannerFit, linkFit, clearSearchFit],
  );
  const fitTo = useCallback(
    (next: MapFit) => {
      openMap(next.mapId);
      setFit(next);
      setFitPoiId(null);
    },
    [openMap],
  );
  /** Directions' map shows another map (a zone tapped, Up) without leaving the tab it was opened from. */
  const openDirectionsMap = useCallback(
    (id: number) => {
      setLinkDismissed(true);
      patch({ [MAP_PARAM]: String(id) });
    },
    [patch],
  );
  const lastDirectionsNonce = useRef(0);
  /** Directions' map looks at a trip or a leg: its map is shown (the tab stays as it was) and the zoom waits for it. Each is stamped later than the one before, so two asked for in the same millisecond are never a tie. */
  const fitDirectionsMap = useCallback(
    (asked: MapFit) => {
      const next = { ...asked, nonce: Math.max(asked.nonce, lastDirectionsNonce.current + 1) };
      lastDirectionsNonce.current = next.nonce;
      openDirectionsMap(next.mapId);
      setFit(next);
      setFitPoiId(null);
    },
    [openDirectionsMap],
  );
  // A place link opens its map; the fit then waits for it. Not once any Directions has opened, or the player moved first (isLinkDismissed).
  const linkMapId = link?.kind === "place" ? link.fit.mapId : null;
  const linkMapOpened = useRef(false);
  useEffect(() => {
    if (linkMapId === null || linkMapOpened.current || isLinkDismissed) return;
    linkMapOpened.current = true;
    patch({ [MAP_PARAM]: String(linkMapId), [MAP_VIEW_PARAM]: MAP_VIEW.map });
  }, [linkMapId, isLinkDismissed, patch]);

  /** Directions to a place's card or row: the link's own pick no longer applies once the player chose where to go. */
  function openDirections(poiId: string) {
    setLinkDismissed(true);
    planner.directionsTo(poiId);
  }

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
    fit: shownFit,
    fitPoiId: pickedFitPoiId(shownFit, fit, fitPoiId, linkFit, link),
    fitTo,
    fitDirectionsMap,
    openDirectionsMap,
    clearFit,
    find,
    mapLayers,
    mapSearch,
    planner,
    travel,
    openDirections,
    linkNote: linkNoteOf(link, isLinkDismissed),
    retryLink: creatures.retry,
    linkPin: link?.kind === "place" ? link.pin : null,
  };
}
