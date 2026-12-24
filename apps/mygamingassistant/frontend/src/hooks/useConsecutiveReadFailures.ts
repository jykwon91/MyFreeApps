import { useState } from "react";
import type { ReadFailures } from "@/types/readFailures";

interface QueryRead {
  isError: boolean;
  error: unknown;
  /** RTK Query's id of the latest request: each poll or refetch is a new one. */
  requestId: string | undefined;
  /** Changes on every successful read. */
  fulfilledTimeStamp: number | undefined;
}

interface Tracked extends ReadFailures {
  key: string | null;
  countedRequestId: string | undefined;
  fulfilledTimeStamp: number | undefined;
}

const NONE: ReadFailures = { count: 0, lastError: undefined };

/**
 * Failed reads in a row of the query watching `key`, cleared by a successful
 * read or a new key. RTK's isError is false while a retry is pending, so
 * failures are counted per request: a notice built on them doesn't flicker.
 */
export function useConsecutiveReadFailures(key: string | null, read: QueryRead): ReadFailures {
  const [tracked, setTracked] = useState<Tracked>({
    key,
    countedRequestId: undefined,
    fulfilledTimeStamp: read.fulfilledTimeStamp,
    ...NONE,
  });

  // Adjusted while rendering (React's pattern for state that follows props), not in an effect.
  let next = tracked;
  if (key !== next.key) {
    next = { key, countedRequestId: undefined, fulfilledTimeStamp: read.fulfilledTimeStamp, ...NONE };
  }
  if (read.fulfilledTimeStamp !== next.fulfilledTimeStamp) {
    next = { ...next, fulfilledTimeStamp: read.fulfilledTimeStamp, ...NONE };
  }
  if (key !== null && read.isError && read.requestId !== next.countedRequestId) {
    next = { ...next, countedRequestId: read.requestId, count: next.count + 1, lastError: read.error };
  }
  if (next !== tracked) setTracked(next);

  return { count: next.count, lastError: next.lastError };
}
