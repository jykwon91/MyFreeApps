import type { EnqueueResult } from "../types/outbox/enqueue-result";

/** The outbox row kind of a note waiting to be captured: its payload is { text }. */
export const ENTRY_OUTBOX_KIND = "entry";

export const ENQUEUE_RESULT = {
  QUEUED: "queued",
  FULL: "full",
} as const satisfies Record<string, EnqueueResult>;

/** Notes the phone keeps waiting at most, under the server's 600 captures an hour, so a full queue drains within one. */
export const OUTBOX_LIMIT = 500;

/** A wait longer than this is "waiting to sync", not "syncing". */
export const OUTBOX_SYNCING_WAIT_MS = 5_000;
