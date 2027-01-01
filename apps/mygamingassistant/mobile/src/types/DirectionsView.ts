import type { DIRECTIONS_VIEW } from "../constants/wowDirections";

/** Directions' two views: the numbered steps, or the route on the map. */
export type DirectionsView = (typeof DIRECTIONS_VIEW)[keyof typeof DIRECTIONS_VIEW];
