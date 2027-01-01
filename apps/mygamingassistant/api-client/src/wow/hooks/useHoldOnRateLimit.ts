import { useEffect, useRef } from "react";
import { guildWaitSeconds } from "../lib/guild/guildWait";

interface ReadFailure {
  /** The read's error, if it has one. Undefined to leave this read out (a screen that doesn't hold). */
  error: unknown;
  isFetching: boolean;
}

/**
 * Takes each failed read's 429 once and holds reads back for the wait it names. A held read that starts again hands back the old failure
 * until its own answer arrives, so a failure already taken is never held twice.
 */
export function useHoldOnRateLimit(hold: (seconds: number) => void, reads: readonly ReadFailure[]): void {
  const handled = useRef<Set<unknown>>(new Set());
  useEffect(() => {
    for (const { error, isFetching } of reads) {
      if (!error || isFetching || handled.current.has(error)) continue;
      handled.current.add(error);
      const seconds = guildWaitSeconds(error);
      if (seconds !== null) hold(seconds);
    }
  }, [reads, hold]);
}
