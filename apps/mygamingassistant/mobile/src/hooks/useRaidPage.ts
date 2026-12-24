import { useGetRaidPageQuery } from "@mygamingassistant/api-client/wow/api/wowRaidsApi";
import { RAID_POLLING } from "@mygamingassistant/api-client/wow/data/raidPage";
import { useGuildRateLimitHold } from "@mygamingassistant/api-client/wow/hooks/useGuildRateLimitHold";
import { guildWaitSeconds } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import { raidPageProblem, SERVER_PROBLEM_MESSAGE } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import type { RaidPage } from "@mygamingassistant/api-client/wow/types/raid";
import { useEffect, useRef, useState } from "react";
import type { RaidPageState } from "../types/RaidPageState";
import { usePollingWhileFocused } from "./usePollingWhileFocused";

interface Kept {
  webId: string;
  page: RaidPage;
  fetchedAt: number | undefined;
}

/**
 * The raid for a phone screen. `webId` is null for a link that isn't a raid's: nothing is asked. The raid is re-read every minute while this screen is
 * showing and the app is in front, and when the app comes back. A 429 holds every read back (none is sent) for the wait the server named, then reads again by itself.
 */
export function useRaidPage(webId: string | null): RaidPageState {
  const { msLeft, hold } = useGuildRateLimitHold();
  const isHeld = msLeft > 0;
  const polling = usePollingWhileFocused(RAID_POLLING.pollingInterval);
  // Held, nothing asks: no polling, no read on return. The query stays started, so the read the wait ends with can be forced.
  const query = useGetRaidPageQuery(webId ?? "", { skip: webId === null, ...polling, pollingInterval: isHeld ? 0 : polling.pollingInterval, refetchOnFocus: !isHeld });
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
  const [kept, setKept] = useState<Kept | null>(null);

  // Each failure is taken once: a held read that starts again hands back the old failure until its own answer arrives.
  const handled = useRef<unknown>(undefined);
  useEffect(() => {
    if (!query.error || query.isFetching || handled.current === query.error) return;
    handled.current = query.error;
    const seconds = guildWaitSeconds(query.error);
    if (seconds !== null) hold(seconds);
  }, [query.error, query.isFetching, hold]);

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
