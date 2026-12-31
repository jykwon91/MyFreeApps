import type { EnqueueResult } from "../types/outbox/enqueue-result";

/** The outbox row kinds, in the order a visit saves them. A row's payload is each kind's own type. */
export const PLACE_OUTBOX_KIND = "place";
export const VISIT_OUTBOX_KIND = "visit";
export const DISH_OUTBOX_KIND = "dish";
export const PHOTO_OUTBOX_KIND = "photo";

export const ENQUEUE_RESULT = {
  QUEUED: "queued",
  FULL: "full",
} as const satisfies Record<string, EnqueueResult>;

/**
 * Rows the phone keeps waiting at most (a visit is a row, each dish and photo another, and a place the first).
 * Under the server's 600 writes an hour, with room for the lookups a row makes to find its place and visit again.
 */
export const OUTBOX_LIMIT = 150;

/** A wait longer than this is "waiting to sync", not "syncing". */
export const OUTBOX_SYNCING_WAIT_MS = 5_000;
