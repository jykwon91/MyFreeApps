import { OUTBOX_MAX_WAIT_MS } from "../constants/outbox";

/**
 * How long until a note may be sent again: 0 when it's due. A wait longer than any the outbox sets means the clock
 * went back since it was set, so the note is due now rather than stuck.
 */
export function outboxWaitMs(nextAt: number, nowMs: number): number {
  const left = nextAt - nowMs;
  if (left <= 0 || left > OUTBOX_MAX_WAIT_MS) return 0;
  return left;
}
