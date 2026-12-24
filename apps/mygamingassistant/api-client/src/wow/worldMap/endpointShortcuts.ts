import { DIRECTIONS_COPY } from "../data/worldMap/directionsCopy";
import type { EndpointShortcut } from "../types/endpointShortcut";
import type { PickPrompts } from "../types/pickPrompts";
import { MY_LOCATION, PICK_TARGET, type PickTarget } from "./trip";

/** The id of the "Choose on map" shortcut; the saved location's is `MY_LOCATION`. */
export const CHOOSE_ON_MAP_SHORTCUT = "map";

/**
 * The picks above the matches for one of the directions' boxes: the start's "Your location" (when one is saved), then
 * "Choose on map" for either end.
 */
export function endpointShortcuts(target: PickTarget, myLocationLabel: string | null, prompts: PickPrompts): EndpointShortcut[] {
  const shortcuts: EndpointShortcut[] = [];
  if (target === PICK_TARGET.start && myLocationLabel) shortcuts.push({ id: MY_LOCATION, primary: DIRECTIONS_COPY.yourLocation, secondary: myLocationLabel });
  shortcuts.push({ id: CHOOSE_ON_MAP_SHORTCUT, primary: DIRECTIONS_COPY.chooseOnMap, secondary: prompts[target] });
  return shortcuts;
}
