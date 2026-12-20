import type { RouteParams } from "../types/RouteParams";

/** A route's parameters as the query the shared code reads. */
export function toSearchParams(routeParams: RouteParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(routeParams)) {
    for (const each of Array.isArray(value) ? value : [value]) {
      if (typeof each === "string") params.append(key, each);
    }
  }
  return params;
}

/** A query as route parameters, a repeated key as one array so none of its values is lost. */
export function toRouteParams(query: URLSearchParams): Record<string, string | string[]> {
  const params: Record<string, string | string[]> = {};
  query.forEach((value, key) => {
    const held = params[key];
    params[key] = held === undefined ? value : [...(Array.isArray(held) ? held : [held]), value];
  });
  return params;
}

/** What to hand `setParams` to turn the query `prev` into `next`: only the keys that differ, a dropped one set to undefined. */
export function routeParamsPatch(prev: URLSearchParams, next: URLSearchParams): Record<string, string | undefined> {
  const patch: Record<string, string | undefined> = {};
  prev.forEach((_value, key) => {
    if (!next.has(key)) patch[key] = undefined;
  });
  next.forEach((value, key) => {
    if (prev.get(key) !== value) patch[key] = value;
  });
  return patch;
}

/** A query as one string whatever its key order, to tell whether two are the same. */
export function queryKey(params: URLSearchParams): string {
  return [...params.entries()].map(([key, value]) => `${key}=${value}`).sort().join("&");
}

/** Whether `params` already holds what `patch` sets: each key at its value, a dropped key absent. */
export function holdsPatch(params: URLSearchParams, patch: Record<string, string | undefined>): boolean {
  return Object.entries(patch).every(([key, value]) => (value === undefined ? !params.has(key) : params.get(key) === value));
}
