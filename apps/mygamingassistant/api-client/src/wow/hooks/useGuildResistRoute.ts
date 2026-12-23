import { useCallback, useMemo } from "react";
import { resistRouteFromParams, withResistRoute } from "../lib/guild/resistParams";
import type { ResistRoute } from "../types/guild/sim/resistRoute";
import { useWowSearchParams } from "./useWowSearchParams";

/** The Help tab's Resistance fights view and school, read from and written to the URL (each change replaces history). */
export function useGuildResistRoute(): [ResistRoute, (patch: Partial<Pick<ResistRoute, "isResist" | "school">>) => void] {
  const [params, setParams] = useWowSearchParams();
  const route = useMemo(() => resistRouteFromParams(params), [params]);
  const update = useCallback(
    (patch: Partial<Pick<ResistRoute, "isResist" | "school">>) =>
      setParams((prev) => withResistRoute(prev, { ...resistRouteFromParams(prev), ...patch }), { replace: true }),
    [setParams],
  );
  return [route, update];
}
