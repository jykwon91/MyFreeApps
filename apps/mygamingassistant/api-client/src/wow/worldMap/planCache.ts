import type { PlanCache } from "../types/planCache";
import type { Directions, RouteEnd } from "./directions";

function endKey({ world, place }: RouteEnd): string {
  return `${world.continent}:${world.wx}:${world.wy}:${world.z ?? ""}:${place.zoneId}:${place.x}:${place.y}:${place.label}`;
}

/** What names a route in the cache: where it starts and where it ends. */
export function planKey(start: RouteEnd, end: RouteEnd): string {
  return `${endKey(start)}>${endKey(end)}`;
}

/** The route between the ends, planned the first time it is asked for and remembered after: the zoom and the steps share one search. */
export function cachedPlan(cache: PlanCache, start: RouteEnd, end: RouteEnd, plan: () => Directions | null): Directions | null {
  const key = planKey(start, end);
  const kept = cache.get(key);
  if (kept !== undefined) return kept;
  const planned = plan();
  cache.set(key, planned);
  return planned;
}

/** Whether the route between the ends has been planned already. */
export function hasPlan(cache: PlanCache, start: RouteEnd, end: RouteEnd): boolean {
  return cache.has(planKey(start, end));
}
