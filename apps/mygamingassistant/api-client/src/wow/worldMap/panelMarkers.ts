import type { MapView, WorldMapData } from "../types/worldMap";
import { isZoneView } from "./mapHitTest";
import { mergeMarkers } from "./layerMarkers";
import { resultMarkers, selectedOnlyMarkers, type MapMarker } from "./mapLayers";
import type { WorldMapModel } from "./worldMapModel";

interface PanelMarkersInput {
  data: WorldMapData;
  map: MapView;
  model: WorldMapModel | null;
  /** The switched-on layers' markers on this map. */
  layerMarkers: readonly MapMarker[];
  /** "Show all on the map" results, drawn instead of the layers; null with no search. */
  searchMarkers: readonly MapMarker[] | null;
  selectedPoiId: string | null;
}

/**
 * The markers a map draws. Layers show on every map. Your results belong on zone maps; a continent or the world
 * shows the layers — except a "Show all" search, whose matches (drawn instead of the layers) show at any zoom.
 */
export function panelMarkers({ data, map, model, layerMarkers, searchMarkers, selectedPoiId }: PanelMarkersInput): MapMarker[] {
  if (searchMarkers) return mergeMarkers(searchMarkers, selectedOnlyMarkers(selectedPoiId, data));
  if (!isZoneView(map)) return [...layerMarkers];
  if (model) return mergeMarkers(resultMarkers(model), layerMarkers);
  return mergeMarkers(selectedOnlyMarkers(selectedPoiId, data), layerMarkers);
}
