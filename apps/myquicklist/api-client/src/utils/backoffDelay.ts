import { OUTBOX_FIRST_BACKOFF_MS, OUTBOX_MAX_BACKOFF_MS, OUTBOX_MAX_RETRY_AFTER_MS } from "../constants/outbox";

/**
 * How long to wait before trying a note again after `attempts` sends that didn't get through: 2 s, doubling, up to
 * 5 min. Jittered to between half and all of that (`random` in [0, 1)), so many waiting phones don't all come back at
 * once. A server that said how long to wait (Retry-After) is waited for at least that long, up to an hour.
 */
export function backoffDelay(attempts: number, random: number, retryAfterMs: number | null): number {
  const exponent = Math.max(attempts, 1) - 1;
  const ceiling = Math.min(OUTBOX_MAX_BACKOFF_MS, OUTBOX_FIRST_BACKOFF_MS * 2 ** exponent);
  const jittered = ceiling / 2 + (ceiling / 2) * random;
  return Math.max(jittered, Math.min(retryAfterMs ?? 0, OUTBOX_MAX_RETRY_AFTER_MS));
}
