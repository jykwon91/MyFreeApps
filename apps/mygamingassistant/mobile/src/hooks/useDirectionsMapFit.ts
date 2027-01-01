import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { endpointFit } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { legFit, routeFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import { useEffect, useRef } from "react";
import { DIRECTIONS_VIEW } from "../constants/wowDirections";
import type { DirectionsLookState } from "../types/DirectionsLookState";
import type { DirectionsMapFitScreen } from "../types/DirectionsMapFitScreen";

/**
 * Directions' map looks at the whole route when the route is first on it, and at a leg when a step is picked: once per
 * route, step and "Show on map", never on every switch between the two views, never for a route still being worked out, and never
 * while a spot is being chosen on the map. A trip with no route to draw (no start yet, or nothing connects the ends) looks at its
 * destination, as Directions opened from a card does: the pin's zone zoomed to the pin for an NPC, spot or point, the whole zone for a zone or city. That is also what a Directions whose walking routes did not load shows.
 */
export function useDirectionsMapFit(data: WorldMapData, screen: DirectionsMapFitScreen, look: DirectionsLookState, step: number | null, routeKey: string | null): void {
  const { planner, fitDirectionsMap } = screen;
  const { route, isPlanning, picking, to } = planner;
  const lastFit = useRef<string | null>(null);
  const lastDestinationFit = useRef<string | null>(null);
  const isMapShown = look.view === DIRECTIONS_VIEW.map;
  const isPicking = picking !== null;
  const hasStops = route !== null && route.stops.length > 0;
  const isDestinationOnly = route !== null && !hasStops && !isPlanning;
  const isRouteSettled = route !== null && hasStops && !isPlanning;
  // Each look is noted so it lands once. When the trip moves to the other kind of look (a route, then none, then the route again) the
  // note of the one left is let go, so coming back fits again.
  useEffect(() => {
    if (isDestinationOnly) lastFit.current = null;
    else if (isRouteSettled) lastDestinationFit.current = null;
  }, [isDestinationOnly, isRouteSettled]);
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

  useEffect(() => {
    if (!isMapShown || !route || !isDestinationOnly || !to) return;
    const { zoneId, world } = route.destination;
    const key = `${zoneId}|${world.continent},${world.wx},${world.wy}|${to.pinpoint}|${look.fitRequest}`;
    if (lastDestinationFit.current === key) return;
    lastDestinationFit.current = key;
    if (isPicking) return;
    const next = endpointFit(data, to);
    if (next) fitDirectionsMap(next);
  }, [isMapShown, route, to, isDestinationOnly, look.fitRequest, isPicking, data, fitDirectionsMap]);
}
