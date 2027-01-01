import { RETRYABLE_STATUSES, SEND_OUTCOME, SERVER_ERROR_MIN_STATUS, UNAUTHORIZED_STATUS } from "../constants/outbox";
import type { SendOutcome } from "../types/outbox/send-outcome";

/**
 * What a send that didn't succeed means for an outbox row. No answer (no status: offline, timed out), a server
 * error, 408 or 429: try again later. 401: the sign-in is over, so wait for the next one and keep the row. Any other
 * 4xx: the server will never take it as it is, so stop trying and let the owner decide.
 */
export function failureOutcome(status: number | undefined, retryAfterMs: number | null): SendOutcome<never> {
  if (status === undefined || status >= SERVER_ERROR_MIN_STATUS || RETRYABLE_STATUSES.has(status)) {
    return { kind: SEND_OUTCOME.RETRY, retryAfterMs };
  }
  if (status === UNAUTHORIZED_STATUS) return { kind: SEND_OUTCOME.PAUSE };
  return { kind: SEND_OUTCOME.POISON };
}
