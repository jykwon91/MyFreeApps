import type { NavigationState } from "expo-router/react-navigation";

/** The names of the routes under the one with this key in a stack, the first at the bottom. */
export function routeNamesBeneath(state: NavigationState, key: string): string[] {
  const index = state.routes.findIndex((route) => route.key === key);
  return state.routes.slice(0, Math.max(index, 0)).map((route) => route.name);
}
