import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";

/** A pin or a cluster of pins on the map, where it is on the map art (pixels of the 1002 × 668 picture). */
export interface MapPinTarget {
  id: string;
  px: number;
  py: number;
  members: readonly MapMarker[];
}
