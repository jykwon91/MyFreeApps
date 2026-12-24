import type { MapStop } from "../../worldMap/mapLayers";
import type { ArtPixel } from "./artPixel";

/** A numbered direction stop placed on a map. */
export interface RouteStopMark {
  stop: MapStop;
  at: ArtPixel;
}
