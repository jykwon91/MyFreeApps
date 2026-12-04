import type { MapLayerChoice } from "../mapLayers/mapLayerChoice";
import type { MapMarks } from "./mapMarks";
import type { MapViewport } from "../mapViewport";

/** What a "Share this view" link recreates: the map, its zoom and centre, the layers, and the sender's marks + route on that map. */
export interface SharedMapView {
  mapId: number;
  viewport: MapViewport;
  layers: MapLayerChoice;
  marks: MapMarks;
}
