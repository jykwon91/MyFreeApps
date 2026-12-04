import type { WowSearchParams } from "@mygamingassistant/api-client/wow/types/platform/wowSearchParams";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { RouteParams } from "../../types/RouteParams";
import { routeParamsPatch, toSearchParams } from "../../utils/routeSearchParams";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";

/** The shared code's page query, kept in the screen's route parameters, so a deep link sets it and Back returns to it. */
export function useRouteSearchParams(): WowSearchParams {
  const routeParams = useLocalSearchParams() as RouteParams;
  const router = useRouter();
  const params = useMemo(() => toSearchParams(routeParams), [routeParams]);
  // Each update starts from the newest query, including one set since the last render.
  const newest = useRef(params);
  useEffect(() => {
    newest.current = params;
  }, [params]);

  const setParams = useCallback<WowSearchParams[1]>(
    (update, options) => {
      if (!options?.replace) notOnPhoneYet("query change that adds to Back's history")();
      const prev = newest.current;
      const next = update(new URLSearchParams(prev));
      newest.current = next;
      router.setParams(routeParamsPatch(prev, next));
    },
    [router],
  );

  return [params, setParams];
}
