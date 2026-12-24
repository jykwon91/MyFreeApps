import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { legFit, routeFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import { useEffect, useRef } from "react";
import { DIRECTIONS_VIEW } from "../constants/wowDirections";
import type { DirectionsLookState } from "../types/DirectionsLookState";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";

/**
 * Directions' map looks at the whole route when the route is first on it, and at a leg when a step is picked: once per
 * route, step and "Show on map", never on every switch between the two views, and never for a route still being worked out.
 */
export function useDirectionsMapFit(data: WorldMapData, screen: WorldMapScreenState, look: DirectionsLookState, step: number | null, routeKey: string | null): void {
  const { planner, fitDirectionsMap } = screen;
  const { route, isPlanning } = planner;
  const lastFit = useRef<string | null>(null);
  const isMapShown = look.view === DIRECTIONS_VIEW.map;
  const hasStops = route !== null && route.stops.length > 0;
  useEffect(() => {
    if (!isMapShown || !route || !hasStops || isPlanning || routeKey === null) return;
    const key = `${routeKey}|${step ?? ""}|${look.fitRequest}`;
    if (lastFit.current === key) return;
    lastFit.current = key;
    const next = (step !== null ? legFit(data, route, step, Date.now()) : null) ?? routeFit(data, route, Date.now());
    if (next) fitDirectionsMap(next);
  }, [isMapShown, route, hasStops, isPlanning, routeKey, step, look.fitRequest, data, fitDirectionsMap]);
}
