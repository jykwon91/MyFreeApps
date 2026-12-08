import type { WowSearchParams } from "@mygamingassistant/api-client/wow/types/platform/wowSearchParams";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { PendingParamsWrite } from "../../types/PendingParamsWrite";
import type { RouteParams } from "../../types/RouteParams";
import { holdsPatch, queryKey, routeParamsPatch, toSearchParams } from "../../utils/routeSearchParams";
import { notOnPhoneYet } from "../../utils/notOnPhoneYet";

/**
 * The shared code's page query, kept in the screen's route parameters, so a deep link sets it and Back returns to it.
 *
 * The route's parameters only change when it renders, and it renders more often than it is written to (and a render can still show
 * an older query). So each write starts from the newest write not yet drawn, and a render clears the writes it shows: a render
 * that shows none of them and the query from before them is a stale one; any other query came from elsewhere, and replaces them.
 * A write sends only the keys it changed, so two copies of this hook on one screen don't put each other's old values back.
 */
export function useRouteSearchParams(): WowSearchParams {
  const routeParams = useLocalSearchParams() as RouteParams;
  const router = useRouter();
  const params = useMemo(() => toSearchParams(routeParams), [routeParams]);
  const drawn = useRef(params);
  const before = useRef(params);
  const pending = useRef<PendingParamsWrite[]>([]);

  useEffect(() => {
    drawn.current = params;
    if (pending.current.length === 0) return;
    const shown = pending.current.findLastIndex(({ patch }) => holdsPatch(params, patch));
    if (shown >= 0) {
      pending.current = pending.current.slice(shown + 1);
      before.current = params;
    } else if (queryKey(params) !== queryKey(before.current)) {
      pending.current = [];
    }
  }, [params]);

  const setParams = useCallback<WowSearchParams[1]>(
    (update, options) => {
      if (!options?.replace) notOnPhoneYet("query change that adds to Back's history")();
      const prev = pending.current.at(-1)?.query ?? drawn.current;
      const next = update(new URLSearchParams(prev));
      const patch = routeParamsPatch(prev, next);
      if (Object.keys(patch).length === 0) return;
      if (pending.current.length === 0) before.current = drawn.current;
      pending.current = [...pending.current, { patch, query: next }];
      router.setParams(patch);
    },
    [router],
  );

  return [params, setParams];
}
