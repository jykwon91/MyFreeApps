import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { destinationFit, legFit, routeFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import { useEffect, useRef } from "react";
import { DIRECTIONS_VIEW } from "../constants/wowDirections";
import type { DirectionsLookState } from "../types/DirectionsLookState";
import type { WorldMapScreenState } from "../types/WorldMapScreenState";

/**
 * Directions' map looks at the whole route when the route is first on it, and at a leg when a step is picked: once per
 * route, step and "Show on map", never on every switch between the two views, never for a route still being worked out, and never
 * while a spot is being chosen on the map. A trip with no route to draw (no start yet, or nothing connects the ends) looks at its
 * destination's own map, as Directions opened from a card does.
 */
export function useDirectionsMapFit(data: WorldMapData, screen: WorldMapScreenState, look: DirectionsLookState, step: number | null, routeKey: string | null): void {
  const { planner, fitDirectionsMap } = screen;
  const { route, isPlanning, picking } = planner;
  const lastFit = useRef<string | null>(null);
  const lastDestinationFit = useRef<string | null>(null);
  const isMapShown = look.view === DIRECTIONS_VIEW.map;
  const isPicking = picking !== null;
  const hasStops = route !== null && route.stops.length > 0;
  useEffect(() => {
    if (!isMapShown || !route || !hasStops || isPlanning || routeKey === null) return;
    const key = `${routeKey}|${step ?? ""}|${look.fitRequest}`;
    if (lastFit.current === key) return;
    lastFit.current = key;
    // While a spot is being chosen the map is the player's: a route that settles meanwhile is noted, not zoomed to, so its zoom lands
    // neither during the choosing nor after Cancel (a pick that makes a new route zooms to that one as usual).
    if (isPicking) return;
    const next = (step !== null ? legFit(data, route, step, Date.now()) : null) ?? routeFit(data, route, Date.now());
    if (next) fitDirectionsMap(next);
  }, [isMapShown, route, hasStops, isPlanning, routeKey, step, look.fitRequest, isPicking, data, fitDirectionsMap]);

  const isDestinationOnly = route !== null && !hasStops && !isPlanning;
  useEffect(() => {
    if (!isMapShown || !route || !isDestinationOnly) return;
    const { zoneId, world } = route.destination;
    const key = `${zoneId}|${world.continent},${world.wx},${world.wy}|${look.fitRequest}`;
    if (lastDestinationFit.current === key) return;
    lastDestinationFit.current = key;
    if (isPicking) return;
    const next = destinationFit(data, route, Date.now());
    if (next) fitDirectionsMap(next);
  }, [isMapShown, route, isDestinationOnly, look.fitRequest, isPicking, data, fitDirectionsMap]);
}
