import type { MapDestination } from "../../worldMap/mapLayers";
import type { ArtPixel } from "./artPixel";

/** The trip's start (A) or destination (B) placed on a map. */
export interface RouteEndMark {
  end: MapDestination;
  at: ArtPixel;
}
