/**
 * The pages that keep their view in the URL read the newest one from the address bar
 * (`useLiveLocation` in @platform/ui). With `createBrowserRouter` the address bar is current
 * only while matched routes have nothing to wait for: a route `loader` or `lazy` holds it back,
 * and quick changes would drop each other again. The quick-change tests build their own routes,
 * so this checks the app's. Load a page's code with `React.lazy` and its data in the page.
 */
import { withRouteErrorBoundary } from "@platform/ui";
import type { RouteObject } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { routes } from "@/routes";

const flatten = (list: RouteObject[]): RouteObject[] => list.flatMap((route) => [route, ...flatten(route.children ?? [])]);

describe("the app's routes", () => {
  it("none makes the router wait before it writes the address bar", () => {
    const all = flatten(withRouteErrorBoundary(routes));
    expect(all.some((route) => route.path === "/:gameSlug/:mapSlug")).toBe(true);
    expect(all.some((route) => route.path === "/wow-forever/gear")).toBe(true);
    const waiting = all.filter((route) => route.loader !== undefined || route.lazy !== undefined);
    expect(waiting.map((route) => route.path ?? "(layout)")).toEqual([]);
  });
});
