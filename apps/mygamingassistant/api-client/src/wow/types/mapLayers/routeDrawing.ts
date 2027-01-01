import type { RouteEndMark } from "./routeEndMark";
import type { RouteLeg } from "./routeLeg";
import type { RouteStopMark } from "./routeStopMark";

/** Everything the trip draws on one map. */
export interface RouteDrawing {
  /** Under-to-over: the highlighted leg is last. */
  legs: RouteLeg[];
  stops: RouteStopMark[];
  a: RouteEndMark | null;
  b: RouteEndMark | null;
  highlight: number | null;
}
