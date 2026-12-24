import type { TripPlanner } from "@mygamingassistant/api-client/wow/hooks/useTripPlanner";
import type { WorldMapScreenState } from "./WorldMapScreenState";

/** What Directions' map zoom reads of the screen: the trip's route, destination and choosing state, and the way to ask the map to look. */
export interface DirectionsMapFitScreen {
  planner: Pick<TripPlanner, "route" | "isPlanning" | "picking" | "to">;
  fitDirectionsMap: WorldMapScreenState["fitDirectionsMap"];
}
