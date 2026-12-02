import type { NavigationState } from "expo-router/react-navigation";
import { routeNamesBeneath } from "./routeNamesBeneath";

/** The name of the route right under the one with this key in a stack, or undefined for the first. */
export function routeUnderneath(state: NavigationState, key: string): string | undefined {
  return routeNamesBeneath(state, key).at(-1);
}
