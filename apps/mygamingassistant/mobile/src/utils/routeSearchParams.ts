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

/** What to hand `router.setParams` to turn the query `prev` into `next`: a dropped key is set to undefined. */
export function routeParamsPatch(prev: URLSearchParams, next: URLSearchParams): Record<string, string | undefined> {
  const patch: Record<string, string | undefined> = {};
  prev.forEach((_value, key) => {
    patch[key] = undefined;
  });
  next.forEach((value, key) => {
    patch[key] = value;
  });
  return patch;
}

/** A query as one string whatever its key order, to tell whether two are the same. */
export function queryKey(params: URLSearchParams): string {
  return [...params.entries()].map(([key, value]) => `${key}=${value}`).sort().join("&");
}
