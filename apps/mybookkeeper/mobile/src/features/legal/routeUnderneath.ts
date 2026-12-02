import type { NavigationState } from "expo-router/react-navigation";

/** The name of the route right under the one with this key in a stack, or undefined for the first. */
export function routeUnderneath(state: NavigationState, key: string): string | undefined {
  return state.routes[state.routes.findIndex((route) => route.key === key) - 1]?.name;
}
