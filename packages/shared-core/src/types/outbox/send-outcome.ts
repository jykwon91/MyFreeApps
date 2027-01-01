/**
 * What one send of an outbox row came to: on the server (with `S`, what the server answered), try again later (no
 * answer, or one that says to wait), stop until signed in again, or refused for good.
 */
export type SendOutcome<S = unknown> =
  | { kind: "sent"; result: S }
  | { kind: "retry"; retryAfterMs: number | null }
  | { kind: "pause" }
  | { kind: "poison" };
