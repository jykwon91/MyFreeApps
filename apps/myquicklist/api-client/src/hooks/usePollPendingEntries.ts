import { useEffect, useMemo, useRef, useState } from "react";
import { SORT_POLL_INTERVAL_MS, SORT_POLL_WINDOW_MS } from "../constants/sortPolling";
import type { Entry } from "../types/entry/entry";
import { isSortPending } from "../utils/isSortPending";

const EMPTY: ReadonlySet<string> = new Set();
const KEY_SEPARATOR = "|";

/** One pending spell of one note: a retry or a fresh claim moves updated_at on and starts a new window. */
function pendingKey(entry: Entry): string {
  return `${entry.client_id}${KEY_SEPARATOR}${entry.updated_at}`;
}

function clientIdOf(key: string): string {
  return key.split(KEY_SEPARATOR)[0] ?? key;
}

function sameSet(a: ReadonlySet<string>, b: readonly string[]): boolean {
  return a.size === b.length && b.every((value) => a.has(value));
}

/**
 * While a note on screen waits on the categorizer and `isActive` (the
 * browser tab is showing; on the phone, the screen is focused and the app in
 * the foreground), calls `poll` every 2 s. A note still waiting a minute after this pending
 * spell first showed is "stalled" (its chip says "Still sorting"); once every
 * waiting note is, polling stops. Returns the stalled notes' client_ids.
 */
export function usePollPendingEntries(
  entries: readonly Entry[],
  poll: () => void,
  isActive: boolean,
): ReadonlySet<string> {
  const keys = useMemo(() => entries.filter(isSortPending).map(pendingKey).sort(), [entries]);
  const keysKey = keys.join(",");
  const [stalled, setStalled] = useState<ReadonlySet<string>>(EMPTY);
  const pollRef = useRef(poll);
  const firstSeen = useRef(new Map<string, number>());

  useEffect(() => {
    pollRef.current = poll;
  }, [poll]);

  useEffect(() => {
    const current = keysKey === "" ? [] : keysKey.split(",");
    const seen = firstSeen.current;
    const start = Date.now();
    for (const key of [...seen.keys()]) if (!current.includes(key)) seen.delete(key);
    for (const key of current) if (!seen.has(key)) seen.set(key, start);
    if (current.length === 0 || !isActive) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      const late = current.filter((key) => now - (seen.get(key) ?? now) >= SORT_POLL_WINDOW_MS);
      setStalled((previous) => (sameSet(previous, late) ? previous : new Set(late)));
      if (late.length === current.length) {
        clearInterval(timer);
        return;
      }
      pollRef.current();
    }, SORT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [keysKey, isActive]);

  return useMemo(() => new Set(keys.filter((key) => stalled.has(key)).map(clientIdOf)), [keys, stalled]);
}
