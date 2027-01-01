import type { DrainStep } from "../types/outbox/drain-step";
import type { OutboxStatus } from "../types/outbox/outbox-status";
import type { SendOutcome } from "../types/outbox/send-outcome";

export const OUTBOX_STATUS = {
  QUEUED: "queued",
  FAILED: "failed",
} as const satisfies Record<string, OutboxStatus>;

export const SEND_OUTCOME = {
  SENT: "sent",
  RETRY: "retry",
  PAUSE: "pause",
  POISON: "poison",
} as const satisfies Record<string, SendOutcome["kind"]>;

/** What one of the drainer's sends leaves it to do: go on to the next row, or stop and wait. */
export const DRAIN_STEP = {
  NEXT: "next",
  WAIT: "wait",
} as const satisfies Record<string, DrainStep>;

/** The first wait after a send that didn't get through; each one after doubles it. */
export const OUTBOX_FIRST_BACKOFF_MS = 2_000;

/** The longest wait between tries, however many have failed. */
export const OUTBOX_MAX_BACKOFF_MS = 300_000;

/** The longest a server's Retry-After is waited for: one asking for longer still gets a try within the hour. */
export const OUTBOX_MAX_RETRY_AFTER_MS = 3_600_000;

/** The longest any row waits, by both rules above: a wait longer than this means the clock went back. */
export const OUTBOX_MAX_WAIT_MS = Math.max(OUTBOX_MAX_BACKOFF_MS, OUTBOX_MAX_RETRY_AFTER_MS);

/** Statuses that mean the server couldn't take it just now, not that it never will. */
export const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([408, 429]);

export const UNAUTHORIZED_STATUS = 401;

export const SERVER_ERROR_MIN_STATUS = 500;
