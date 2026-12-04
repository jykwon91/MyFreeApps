import { useCallback } from "react";
import { useLocation, type Path } from "react-router-dom";
import type { IsSamePage } from "../types/is-same-page";

const samePath: IsSamePage = (live, rendered) => live === rendered;

/**
 * Reads where the page is now, including a navigation React hasn't rendered yet. React Router renders
 * navigations as transitions, so `useLocation` can be one change behind when the next one is made.
 *
 * A browser router writes the address bar synchronously on navigation (and Back updates it before React
 * hears of it), so while it shows this page it is the newest location. With a data router
 * (`createBrowserRouter`) that holds only while the matched routes have no loaders: with one, the address
 * bar waits for it. A router that doesn't drive the address bar (the in-memory router in tests) falls
 * back to the rendered location.
 *
 * A page that changes its own path (a picked tab in the path) passes `isSamePage`, which must be stable.
 */
export function useLiveLocation(isSamePage: IsSamePage = samePath): () => Path {
  const { pathname, search, hash } = useLocation();
  return useCallback(() => {
    const live = window.location;
    if (!isSamePage(live.pathname, pathname)) return { pathname, search, hash };
    return { pathname: live.pathname, search: live.search, hash: live.hash };
  }, [isSamePage, pathname, search, hash]);
}
