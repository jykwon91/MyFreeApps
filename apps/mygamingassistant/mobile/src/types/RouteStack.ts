import type { RouteBelow } from "./RouteBelow";

/** A stack navigator's screens, oldest first, and which one is on top. */
export interface RouteStack {
  index?: number;
  routes: readonly RouteBelow[];
}
