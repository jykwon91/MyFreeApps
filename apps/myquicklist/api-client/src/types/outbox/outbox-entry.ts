import type { OutboxState } from "./outbox-state";

/** A note saved on the phone and not yet on the server (one outbox row). */
export interface OutboxEntry {
  /** Order of saving: the outbox sends the lowest first. */
  seq: number;
  /** Sent with every attempt, so the server keeps one note however often it arrives. */
  client_id: string;
  /** The account that wrote it: it is only ever sent signed in as that account. */
  account_id: string;
  text: string;
  /** When it was jotted, not when it got through, so the notes keep their order. */
  captured_at: string;
  /** Sends that didn't get through, for the backoff. */
  attempts: number;
  /** Epoch ms before which it isn't sent again; 0 is now. */
  next_at: number;
  state: OutboxState;
}
