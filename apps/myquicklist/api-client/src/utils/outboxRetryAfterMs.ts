import { OUTBOX_MAX_RETRY_AFTER_MS } from "@platform/core/constants/outbox";
import { retryAfterSeconds } from "@platform/core/utils/retryAfterSeconds";

/** A Retry-After as the outbox waits it out, in milliseconds: never more than an hour, whatever the server says. Null without one. */
export function outboxRetryAfterMs(header: string | undefined, nowMs: number): number | null {
  const seconds = retryAfterSeconds(header, nowMs);
  if (seconds === null) return null;
  return Math.min(seconds * 1000, OUTBOX_MAX_RETRY_AFTER_MS);
}
