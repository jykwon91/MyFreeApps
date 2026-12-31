import { routeForSystemPath } from "../src/utils/routeForSystemPath";

/** Every link from outside the app (the widgets, the control) passes through here; see routeForSystemPath. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return routeForSystemPath(path);
}
