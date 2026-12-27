import { useEffect, useRef } from "react";

interface RefreshWatchOptions {
  /** How often to re-read the thing being refreshed. */
  pollMs: number;
  /** Stop waiting after this long. */
  timeoutMs: number;
  /** Runs on every poll, before `refetch`. */
  onPoll: () => void;
  /** Runs once when the wait times out. */
  onGiveUp: () => void;
}

/**
 * While `active`, re-read the refreshed thing every `pollMs` and give up after `timeoutMs`.
 * Stops as soon as `active` turns false (the page saw the refresh finish). A new `refetch` function each render
 * does not restart the wait, so the give-up timer always runs its full length.
 */
export function useRefreshWatch(active: boolean, refetch: () => unknown, options: RefreshWatchOptions): void {
  const latest = useRef(options);
  const latestRefetch = useRef(refetch);
  useEffect(() => {
    latest.current = options;
    latestRefetch.current = refetch;
  });

  useEffect(() => {
    if (!active) return undefined;
    const poll = setInterval(() => {
      latest.current.onPoll();
      void latestRefetch.current();
    }, latest.current.pollMs);
    const giveUp = setTimeout(() => latest.current.onGiveUp(), latest.current.timeoutMs);
    return () => {
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [active]);
}
