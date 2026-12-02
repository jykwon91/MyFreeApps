import { lineupsApi } from "@mygamingassistant/api-client/store/lineupsApi";
import { useDispatch, useStore } from "react-redux";
import type { AppDispatch } from "../lib/store";

/** The part of the store this hook reads: the lineups API's cache, as its selectors type it. */
type LineupsApiState = Parameters<ReturnType<typeof lineupsApi.endpoints.getLineup.select>>[0];

/**
 * Asks again for lineups loaded one by one, so pulling to refresh also retries the ones that failed. Only those already
 * asked for (a row is showing them) are asked again; the rest would be requests for lineups nothing displays.
 */
export function useRefetchLineups(): (lineupIds: readonly string[]) => Promise<unknown> {
  const dispatch = useDispatch<AppDispatch>();
  const store = useStore<LineupsApiState>();
  return (lineupIds) =>
    Promise.all(
      lineupIds
        .filter((lineupId) => !lineupsApi.endpoints.getLineup.select(lineupId)(store.getState()).isUninitialized)
        .map(async (lineupId) => {
          const request = dispatch(lineupsApi.endpoints.getLineup.initiate(lineupId, { forceRefetch: true }));
          await request;
          request.unsubscribe();
        }),
    );
}
