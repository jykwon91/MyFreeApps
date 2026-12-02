import { lineupsApi } from "@mygamingassistant/api-client/store/lineupsApi";
import { useDispatch } from "react-redux";
import type { AppStore } from "../lib/store";

/** Asks again for lineups loaded one by one, so pulling to refresh also retries the ones that failed. */
export function useRefetchLineups(): (lineupIds: readonly string[]) => Promise<unknown> {
  const dispatch = useDispatch<AppStore["dispatch"]>();
  return (lineupIds) =>
    Promise.all(
      lineupIds.map(async (lineupId) => {
        const request = dispatch(lineupsApi.endpoints.getLineup.initiate(lineupId, { forceRefetch: true }));
        await request;
        request.unsubscribe();
      }),
    );
}
