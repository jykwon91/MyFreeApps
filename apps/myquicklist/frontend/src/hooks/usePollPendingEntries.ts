import { useEffect, useMemo, useRef, useState } from "react";
import { SORT_POLL_INTERVAL_MS, SORT_POLL_WINDOW_MS } from "@myquicklist/api-client/constants/sortPolling";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { isSortPending } from "@myquicklist/api-client/utils/isSortPending";

const EMPTY: ReadonlySet<string> = new Set();

/**
 * While any note on screen is waiting on the categorizer, reloads them every
 * 2 s. A note still waiting a minute after it first showed here is "stalled":
 * it stops counting towards the polling and its chip says "Still sorting".
 */
export function usePollPendingEntries(entries: readonly Entry[], refetch: () => void): ReadonlySet<string> {
  const pendingIds = useMemo(() => entries.filter(isSortPending).map((entry) => entry.id), [entries]);
  const pendingKey = [...pendingIds].sort().join(",");
  const [stalled, setStalled] = useState<ReadonlySet<string>>(EMPTY);
  const refetchRef = useRef(refetch);
  const firstSeen = useRef(new Map<string, number>());

  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    const ids = pendingKey === "" ? [] : pendingKey.split(",");
    const seen = firstSeen.current;
    const start = Date.now();
    for (const id of [...seen.keys()]) if (!ids.includes(id)) seen.delete(id);
    for (const id of ids) if (!seen.has(id)) seen.set(id, start);
    if (ids.length === 0) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      const late = ids.filter((id) => now - (seen.get(id) ?? now) >= SORT_POLL_WINDOW_MS);
      setStalled(new Set(late));
      if (late.length < ids.length) refetchRef.current();
    }, SORT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [pendingKey]);

  return useMemo(() => new Set(pendingIds.filter((id) => stalled.has(id))), [pendingIds, stalled]);
}
