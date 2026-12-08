import type { WowSearchParams } from "@mygamingassistant/api-client/wow/types/platform/wowSearchParams";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { RouteParams } from "../../types/RouteParams";
import { queryKey, routeParamsPatch, toSearchParams } from "../../utils/routeSearchParams";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";

/** The shared code's page query, kept in the screen's route parameters, so a deep link sets it and Back returns to it. */
export function useRouteSearchParams(): WowSearchParams {
  const routeParams = useLocalSearchParams() as RouteParams;
  const router = useRouter();
  const params = useMemo(() => toSearchParams(routeParams), [routeParams]);
  // Each update starts from the newest query, including one set since the last render.
  const newest = useRef(params);
  // Writes the route hasn't rendered yet. Rapid presses make several; the route renders each in turn, and an
  // earlier one arriving late must not wind `newest` back over a later one.
  const unrendered = useRef(0);
  useEffect(() => {
    if (unrendered.current > 0) {
      unrendered.current -= 1;
      if (queryKey(params) === queryKey(newest.current)) unrendered.current = 0;
      if (unrendered.current > 0) return;
    }
    newest.current = params;
  }, [params]);

  const setParams = useCallback<WowSearchParams[1]>(
    (update, options) => {
      if (!options?.replace) notOnPhoneYet("query change that adds to Back's history")();
      const prev = newest.current;
      const next = update(new URLSearchParams(prev));
      newest.current = next;
      if (queryKey(next) !== queryKey(prev)) unrendered.current += 1;
      router.setParams(routeParamsPatch(prev, next));
    },
    [router],
  );

  return [params, setParams];
}
