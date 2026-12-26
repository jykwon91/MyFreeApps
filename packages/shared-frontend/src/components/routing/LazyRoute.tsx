import { Suspense } from "react";
import type { LazyRouteProps } from "../../types/lazy-route-props";

/**
 * Suspense boundary around one lazy page, so the layout around it stays mounted
 * and the page's own skeleton-shaped `fallback` shows while its chunk downloads.
 * A chunk that fails to load reaches the router's errorElement
 * (withRouteErrorBoundary), which offers a retry.
 *
 *   { path: "/scenarios", element: <LazyRoute fallback={<ScenariosSkeleton />}><Scenarios /></LazyRoute> }
 */
export default function LazyRoute({ fallback, children }: LazyRouteProps) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}
