import { useGetRaidPageQuery } from "@mygamingassistant/api-client/wow/api/wowRaidsApi";
import { RAID_POLLING } from "@mygamingassistant/api-client/wow/data/raidPage";
import { useRateLimitHold } from "@mygamingassistant/api-client/wow/hooks/useRateLimitHold";
import { useHoldOnRateLimit } from "@mygamingassistant/api-client/wow/hooks/useHoldOnRateLimit";
import { guildWaitSeconds } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import { raidPageProblem, SERVER_PROBLEM_MESSAGE } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import { useEffect, useRef, useState } from "react";
import type { RaidKept } from "../types/RaidKept";
import type { RaidPageState } from "../types/RaidPageState";
import { usePollingWhileFocused } from "./usePollingWhileFocused";

/**
 * The raid for a phone screen. `webId` is null for a link that isn't a raid's: nothing is asked. The raid is re-read every minute while this screen is
 * showing and the app is in front, and when the app comes back. A 429 holds every read back (none is sent: no polling, no read on return or on reconnecting) for 60 s (the shared query carries no Retry-After, so the default wait), then reads again by itself.
 */
export function useRaidPage(webId: string | null): RaidPageState {
  const { msLeft, hold } = useRateLimitHold();
  const isHeld = msLeft > 0;
  const polling = usePollingWhileFocused(RAID_POLLING.pollingInterval);
  // Held, nothing asks: no polling, no read on return or on reconnecting. The query stays started, so the read the wait ends with can be forced.
  const query = useGetRaidPageQuery(webId ?? "", { skip: webId === null, ...polling, pollingInterval: isHeld ? 0 : polling.pollingInterval, refetchOnFocus: !isHeld, refetchOnReconnect: !isHeld });
  const { refetch } = query;
  const wasHeld = useRef(false);
  useEffect(() => {
    if (isHeld) {
      wasHeld.current = true;
      return;
    }
    if (!wasHeld.current) return;
    wasHeld.current = false;
    void refetch();
  }, [isHeld, refetch]);
  const [kept, setKept] = useState<RaidKept | null>(null);

  useHoldOnRateLimit(hold, [{ error: query.error, isFetching: query.isFetching }]);

  if (query.currentData && webId !== null && (kept?.webId !== webId || kept.page !== query.currentData || kept.fetchedAt !== query.fulfilledTimeStamp)) {
    setKept({ webId, page: query.currentData, fetchedAt: query.fulfilledTimeStamp });
  }
  const shown = kept?.webId === webId ? kept : null;
  const problem = isHeld || guildWaitSeconds(query.error) !== null ? null : raidPageProblem(query.error, () => SERVER_PROBLEM_MESSAGE);
  return {
    page: shown?.page ?? null,
    fetchedAt: shown?.fetchedAt,
    problem,
    isFetching: query.isFetching,
    msLeft,
    refetch: () => (webId === null || isHeld ? Promise.resolve() : query.refetch()),
  };
}
