import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { LayerCounts } from "@mygamingassistant/api-client/wow/types/mapLayers/layerCounts";
import { layerCounts, markersByLayer, visibleLayerMarkers } from "@mygamingassistant/api-client/wow/worldMap/layerMarkers";
import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { panelMarkers } from "@mygamingassistant/api-client/wow/worldMap/panelMarkers";
import { useMemo } from "react";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";

/** The phone hasn't the herb, ore and rare files: their layers are left out, not loading. */
const NOT_LOADED = { gathering: null, rares: null } as const;

/** The markers the Map tab draws (as the website's map does) and how many each layer has on this map. */
export function useMapTabMarkers(data: WorldMapData, screen: WorldMapScreenState): { markers: MapMarker[]; counts: LayerCounts } {
  const { map, settings, model, selectedPoiId, mapLayers, mapSearch } = screen;
  const { faction, classId, level } = settings;
  const byLayer = useMemo(() => markersByLayer(data, map, { faction, classId, level, ...NOT_LOADED }), [data, map, faction, classId, level]);
  const { layers } = mapLayers.settings;
  const markers = useMemo(
    () => panelMarkers({ data, map, model, layerMarkers: visibleLayerMarkers(byLayer, layers), searchMarkers: mapSearch.markers, selectedPoiId }),
    [data, map, model, byLayer, layers, mapSearch.markers, selectedPoiId],
  );
  const counts = useMemo(() => layerCounts(byLayer, NOT_LOADED), [byLayer]);
  return { markers, counts };
}
