import type { EnqueueResult } from "../types/outbox/enqueue-result";
import type { OutboxState } from "../types/outbox/outbox-state";
import type { SendOutcome } from "../types/outbox/send-outcome";

export const OUTBOX_STATE = {
  QUEUED: "queued",
  FAILED: "failed",
} as const satisfies Record<string, OutboxState>;

export const SEND_OUTCOME = {
  SENT: "sent",
  RETRY: "retry",
  PAUSE: "pause",
  POISON: "poison",
} as const satisfies Record<string, SendOutcome["kind"]>;

export const ENQUEUE_RESULT = {
  QUEUED: "queued",
  FULL: "full",
} as const satisfies Record<string, EnqueueResult>;

/** Notes the phone keeps waiting at most, under the server's 600 captures an hour, so a full queue drains within one. */
export const OUTBOX_LIMIT = 500;

/** The first wait after a send that didn't get through; each one after doubles it. */
export const OUTBOX_FIRST_BACKOFF_MS = 2_000;

/** The longest wait between tries, however many have failed. */
export const OUTBOX_MAX_BACKOFF_MS = 300_000;

/** The longest a server's Retry-After is waited for: one asking for longer still gets a try within the hour. */
export const OUTBOX_MAX_RETRY_AFTER_MS = 3_600_000;

/** The longest any note waits, by both rules above: a wait longer than this means the clock went back. */
export const OUTBOX_MAX_WAIT_MS = Math.max(OUTBOX_MAX_BACKOFF_MS, OUTBOX_MAX_RETRY_AFTER_MS);

/** After this many sends of one note fail in one run of the app, it is tried only every 5 minutes. */
export const OUTBOX_FAILURES_BEFORE_CAP = 8;

/** A wait longer than this is "waiting to sync", not "syncing". */
export const OUTBOX_SYNCING_WAIT_MS = 5_000;

/** Statuses that mean the server couldn't take it just now, not that it never will. */
export const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([408, 429]);

export const UNAUTHORIZED_STATUS = 401;

export const SERVER_ERROR_MIN_STATUS = 500;
