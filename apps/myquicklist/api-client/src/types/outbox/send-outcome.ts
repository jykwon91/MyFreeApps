import type { Entry } from "../entry/entry";

/**
 * What one send of an outbox note came to: on the server (with the server's copy), try again later (no answer,
 * or one that says to wait), stop until signed in again, or refused for good.
 */
export type SendOutcome =
  | { kind: "sent"; entry: Entry }
  | { kind: "retry"; retryAfterMs: number | null }
  | { kind: "pause" }
  | { kind: "poison" };
