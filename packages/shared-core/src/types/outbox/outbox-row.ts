import type { OutboxStatus } from "./outbox-status";

/**
 * One thing saved on the phone and not yet on the server. `kind` says what it is (each kind has its own sender) and
 * `payload` is what that sender needs, stored as JSON; its type is the sender's to know.
 */
export interface OutboxRow<P = unknown> {
  /** Order of saving: the outbox sends the lowest first. Never reused, so a `depends_on` never points at a stranger. */
  id: number;
  /** Sent with every attempt, so the server keeps one thing however often it arrives. */
  client_id: string;
  /** The account that wrote it: it is only ever sent signed in as that account. */
  account_id: string;
  kind: string;
  payload: P;
  /** A file kept for it (a photo), copied into the app's document directory, or null. */
  file_uri: string | null;
  /** The `id` of the row this one waits for: it isn't due while that row is still in the outbox. Null for none. */
  depends_on: number | null;
  /** Sends that didn't get through, for the backoff. */
  attempts: number;
  /** Epoch ms before which it isn't sent again; 0 is now. */
  next_attempt_at: number;
  status: OutboxStatus;
  /** When it happened, not when it got through, so rows keep their order on the server. */
  captured_at: string;
  /** When it went into the outbox (ISO 8601). */
  created_at: string;
}
