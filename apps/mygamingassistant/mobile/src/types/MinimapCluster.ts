import type { MinimapPin } from "./MinimapPin";

/** Pins too close to touch apart, drawn as one badge at their average spot (a single pin is a cluster of one). */
export interface MinimapCluster {
  x: number;
  y: number;
  pins: MinimapPin[];
}
