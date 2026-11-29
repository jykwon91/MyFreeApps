import { useEffect, useMemo, type ReactNode } from "react";
import { createRoutesFromChildren, matchRoutes, useLocation, useRoutes } from "react-router-dom";
import { routePatternOf } from "@platform/core/utils/routePatternOf";
import { setReportedScreen } from "@/shared/lib/report-frontend-error";

export interface ReportedRoutesProps {
  children: ReactNode;
}

/**
 * `<Routes>`, and tells error reports the route pattern showing ("/invite/:token"), not the address,
 * which can carry a token. No route matched: no screen.
 */
export default function ReportedRoutes({ children }: ReportedRoutesProps) {
  const location = useLocation();
  const routes = useMemo(() => createRoutesFromChildren(children), [children]);
  const matches = matchRoutes(routes, location);
  const pattern = matches ? routePatternOf(matches.map((match) => match.route.path)) : null;
  useEffect(() => {
    setReportedScreen(pattern);
  }, [pattern]);
  return useRoutes(routes, location);
}
