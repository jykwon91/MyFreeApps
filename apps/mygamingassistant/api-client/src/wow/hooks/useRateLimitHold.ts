import { useCallback, useEffect, useState } from "react";
import { GUILD_RATE_WAIT_TICK_MS } from "../data/guild/guildRateLimitConfig";

const MS_PER_SECOND = 1_000;

interface RateLimitHold {
  /** Milliseconds until reads may be sent again; 0 when they may. */
  msLeft: number;
  /** The server said "too many": hold reads for this many seconds, counted from now on this device's clock. */
  hold: (seconds: number) => void;
}

/** Holds reads (guild recipe search, Help each other, the raid page) back after a 429, counting down each second so the words follow and the read starts again by itself. */
export function useRateLimitHold(): RateLimitHold {
  const [now, setNow] = useState(() => Date.now());
  const [until, setUntil] = useState(0);
  const hold = useCallback((seconds: number) => {
    const arrived = Date.now();
    setNow(arrived);
    // A later, shorter Retry-After never shortens a wait already running.
    setUntil((current) => Math.max(current, arrived + seconds * MS_PER_SECOND));
  }, []);
  const msLeft = Math.max(until - now, 0);
  const isHeld = msLeft > 0;
  useEffect(() => {
    if (!isHeld) return undefined;
    const tick = setInterval(() => setNow(Date.now()), GUILD_RATE_WAIT_TICK_MS);
    return () => clearInterval(tick);
  }, [isHeld]);
  return { msLeft, hold };
}
