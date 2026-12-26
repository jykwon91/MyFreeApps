import type { ReactNode } from "react";

export interface LazyRouteProps {
  /** Shown while the page's chunk downloads; mirrors the loaded page's layout. */
  fallback: ReactNode;
  children: ReactNode;
}
