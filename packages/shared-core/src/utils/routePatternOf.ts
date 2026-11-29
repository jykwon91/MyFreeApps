/**
 * The pattern of a matched route, from the paths of every route that matched, outermost first:
 * ["/", "invite/:token"] is "/invite/:token". A path of its own ("/admin") replaces what came before.
 * Undefined entries (layout and index routes) add nothing.
 */
export function routePatternOf(paths: readonly (string | undefined)[]): string {
  let pattern = "";
  for (const path of paths) {
    if (!path) continue;
    pattern = path.startsWith("/") ? path : `${pattern}/${path}`;
  }
  const joined = pattern.replace(/\/{2,}/g, "/");
  return joined.length > 1 ? joined.replace(/\/$/, "") : "/";
}
