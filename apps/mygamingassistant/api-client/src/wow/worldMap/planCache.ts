import type { PlanCache } from "../types/planCache";
import type { Directions, RouteEnd } from "./directions";

function endKey({ world, place }: RouteEnd): string {
  return `${world.continent}:${world.wx}:${world.wy}:${world.z ?? ""}:${place.zoneId}:${place.x}:${place.y}:${place.label}`;
}

/** Routes kept (the least recently used go first): enough for swapping and going back, and a long session of trips doesn't grow it. */
export const PLAN_CACHE_LIMIT = 8;

/** What names a route in the cache: where it starts and where it ends. */
export function planKey(start: RouteEnd, end: RouteEnd): string {
  return `${endKey(start)}>${endKey(end)}`;
}

/** The route between the ends, planned the first time it is asked for and remembered after: the zoom and the steps share one search. */
export function cachedPlan(cache: PlanCache, start: RouteEnd, end: RouteEnd, plan: () => Directions | null): Directions | null {
  const key = planKey(start, end);
  const kept = cache.get(key);
  if (kept !== undefined) {
    // Used again: it moves to the back, so the ones dropped past the limit are the ones not used for longest.
    cache.delete(key);
    cache.set(key, kept);
    return kept;
  }
  const planned = plan();
  cache.set(key, planned);
  if (cache.size > PLAN_CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return planned;
}

/** Whether the route between the ends has been planned already. */
export function hasPlan(cache: PlanCache, start: RouteEnd, end: RouteEnd): boolean {
  return cache.has(planKey(start, end));
}
