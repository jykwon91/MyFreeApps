import type { ArtPixel } from "../types/mapLayers/artPixel";
import type { RouteDrawing } from "../types/mapLayers/routeDrawing";
import type { RouteEndMark } from "../types/mapLayers/routeEndMark";
import type { RouteLeg } from "../types/mapLayers/routeLeg";
import type { MapView, WorldPoint } from "../types/worldMap";
import { ROUTE_LEG_DASH } from "../data/worldMap/routeStyle";
import { worldToArtPixel } from "./artPixel";
import type { StepKind } from "./directions";
import type { MapDestination, MapRoute } from "./mapLayers";
import { mapShows } from "./mapGeometry";

function samePoint(a: WorldPoint, b: WorldPoint): boolean {
  return a.continent === b.continent && Math.abs(a.wx - b.wx) < 1 && Math.abs(a.wy - b.wy) < 1;
}

/** One leg per step, from the previous stop (or A): a walk's path when it has one, else a straight line. */
function routeLegs(map: MapView, route: MapRoute | null): RouteLeg[] {
  if (!route?.origin) return [];
  const legs: RouteLeg[] = [];
  let prev = worldToArtPixel(map, route.origin.world);
  for (const stop of route.stops) {
    const at = worldToArtPixel(map, stop.world);
    const path = stop.path?.flatMap((p) => worldToArtPixel(map, p) ?? []);
    if (path && path.length > 1) legs.push({ points: path, kind: stop.kind, number: stop.number });
    else if (prev && at) legs.push({ points: [prev, at], kind: stop.kind, number: stop.number });
    prev = at;
  }
  return legs;
}

function endMark(map: MapView, end: MapDestination | null): RouteEndMark | null {
  if (!end || !mapShows(map, end.world)) return null;
  const at = worldToArtPixel(map, end.world);
  return at && { end, at };
}

/**
 * What the trip draws on `map`: a leg per step (the highlighted one last, over the others), the numbered stops that are on
 * this map (B stands on the last stop, so that one is left to B's own mark), and A and B when this map shows them.
 */
export function routeDrawing(map: MapView, route: MapRoute | null): RouteDrawing {
  const highlight = route?.highlight ?? null;
  const destination = route?.destination ?? null;
  const legs = routeLegs(map, route).sort((a, b) => Number(a.number === highlight) - Number(b.number === highlight));
  const stops = (route?.stops ?? []).flatMap((stop) => {
    if (!mapShows(map, stop.world) || (destination && samePoint(stop.world, destination.world))) return [];
    const at = worldToArtPixel(map, stop.world);
    return at ? [{ stop, at }] : [];
  });
  return { legs, stops, a: endMark(map, route?.origin ?? null), b: endMark(map, destination), highlight };
}

/** A leg's dash pattern at a zoom, so the dashes keep their size on screen; undefined for a solid line. */
export function scaledDashOf(kind: StepKind, scale: number): number[] | undefined {
  return ROUTE_LEG_DASH[kind]?.map((n) => n / scale);
}

/** A leg's points as an SVG polyline's `points`, in art pixels to a tenth. */
export function routePointList(points: readonly ArtPixel[]): string {
  return points.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" ");
}
