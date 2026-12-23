import { Suspense, type ReactNode } from "react";

interface LazyRouteProps {
  /** Shown while the page's chunk downloads; mirrors the loaded page's layout. */
  fallback: ReactNode;
  children: ReactNode;
}

/** Suspense boundary around one lazy page, so the layout around it stays mounted. */
export default function LazyRoute({ fallback, children }: LazyRouteProps) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}
