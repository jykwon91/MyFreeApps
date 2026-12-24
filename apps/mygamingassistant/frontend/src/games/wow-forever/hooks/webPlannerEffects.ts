import {
  PLANNER_FOCUS,
  type PlannerEffects,
  type PlannerFocus,
} from "@mygamingassistant/api-client/wow/hooks/useTripPlanner";
import {
  DESTINATION_DIRECTIONS_ID,
  DIRECTIONS_HEADING_ID,
  FROM_FIELD_ID,
  PLANNER_SEARCH_ID,
} from "@/games/wow-forever/components/worldMap/plannerIds";

const FOCUS_ID: Readonly<Record<PlannerFocus, string>> = {
  [PLANNER_FOCUS.search]: PLANNER_SEARCH_ID,
  [PLANNER_FOCUS.destinationDirections]: DESTINATION_DIRECTIONS_ID,
  [PLANNER_FOCUS.fromField]: FROM_FIELD_ID,
  [PLANNER_FOCUS.directionsHeading]: DIRECTIONS_HEADING_ID,
};

/** The route planner's page effects on the website: move focus once the next render is on screen, and scroll the directions into view. */
export const webPlannerEffects: PlannerEffects = {
  focus: (target) => window.requestAnimationFrame(() => document.getElementById(FOCUS_ID[target])?.focus({ preventScroll: true })),
  revealDirections: () =>
    window.requestAnimationFrame(() => document.getElementById(DIRECTIONS_HEADING_ID)?.scrollIntoView?.({ block: "nearest" })),
};
