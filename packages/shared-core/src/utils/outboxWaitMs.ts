import { OUTBOX_MAX_WAIT_MS } from "../constants/outbox";

/**
 * How long until a row may be sent again: 0 when it's due. A wait longer than any the outbox sets means the clock
 * went back since it was set, so the row is due now rather than stuck.
 */
export function outboxWaitMs(nextAttemptAt: number, nowMs: number): number {
  const left = nextAttemptAt - nowMs;
  if (left <= 0 || left > OUTBOX_MAX_WAIT_MS) return 0;
  return left;
}
