import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback } from "react";
import { DEFAULT_MACROS_VIEW, MACROS_VIEW_PARAM } from "../constants/wowMacros";
import type { MacrosView } from "../types/MacrosView";
import { macrosView } from "../utils/macrosView";

/** The Macros screen's list, kept in the route's parameters (replaced, so Back leaves the screen). */
export function useMacrosView(): [MacrosView, (view: MacrosView) => void] {
  const [params, setParams] = useWowSearchParams();
  const setView = useCallback(
    (view: MacrosView) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (view === DEFAULT_MACROS_VIEW) next.delete(MACROS_VIEW_PARAM);
          else next.set(MACROS_VIEW_PARAM, view);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [macrosView(params), setView];
}
