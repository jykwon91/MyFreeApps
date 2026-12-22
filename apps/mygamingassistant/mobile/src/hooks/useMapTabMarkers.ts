import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { LayerCounts } from "@mygamingassistant/api-client/wow/types/mapLayers/layerCounts";
import { layerCounts, markersByLayer, visibleLayerMarkers } from "@mygamingassistant/api-client/wow/worldMap/layerMarkers";
import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { mapShows } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { panelMarkers } from "@mygamingassistant/api-client/wow/worldMap/panelMarkers";
import { useMemo } from "react";
import { PHONE_UNLOADED_LAYER_FILES } from "../constants/wowMapLayers";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";


/** The markers the Map tab draws on this map (as the website's map does) and how many each layer has on it. */
export function useMapTabMarkers(data: WorldMapData, screen: WorldMapScreenState): { markers: MapMarker[]; counts: LayerCounts } {
  const { map, settings, model, selectedPoiId, mapLayers, mapSearch } = screen;
  const { faction, classId, level } = settings;
  const byLayer = useMemo(() => markersByLayer(data, map, { faction, classId, level, ...PHONE_UNLOADED_LAYER_FILES }), [data, map, faction, classId, level]);
  const { layers } = mapLayers.settings;
  // Your results are listed for the whole area; only those on this map are drawn (and counted in its name).
  const markers = useMemo(
    () =>
      panelMarkers({ data, map, model, layerMarkers: visibleLayerMarkers(byLayer, layers), searchMarkers: mapSearch.markers, selectedPoiId }).filter((marker) =>
        mapShows(map, marker.world),
      ),
    [data, map, model, byLayer, layers, mapSearch.markers, selectedPoiId],
  );
  const counts = useMemo(() => layerCounts(byLayer, PHONE_UNLOADED_LAYER_FILES), [byLayer]);
  return { markers, counts };
}
