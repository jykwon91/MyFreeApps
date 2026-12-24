import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";

/** The map on screen and how far it is zoomed in and where. */
export interface MapViewed {
  mapId: number;
  view: MapViewport;
}
