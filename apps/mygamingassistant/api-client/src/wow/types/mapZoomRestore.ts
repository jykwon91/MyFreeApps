import type { MapViewport } from "./mapViewport";

/** A zoom + pan for the map canvas to put back once `mapId` is on screen. */
export interface MapZoomRestore {
  mapId: number;
  zoom: MapViewport;
}
