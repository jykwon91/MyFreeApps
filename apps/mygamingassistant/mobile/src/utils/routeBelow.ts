import type { RouteBelow } from "../types/RouteBelow";
import type { RouteStack } from "../types/RouteStack";

/** The screen under the one on top of `stack`. */
export function routeBelow(stack: RouteStack | undefined): RouteBelow | undefined {
  if (!stack || stack.index === undefined) return undefined;
  return stack.routes[stack.index - 1];
}
