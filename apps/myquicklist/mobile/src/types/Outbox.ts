import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EnqueueResult } from "@myquicklist/api-client/types/outbox/enqueue-result";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { OutboxState } from "@myquicklist/api-client/types/outbox/outbox-state";

/** The phone's outbox, for every signed-in screen (useOutbox). */
export interface Outbox {
  /** The signed-in account's notes still on the phone, oldest first. */
  entries: readonly OutboxEntry[];
  /** client_id to state for those notes, leaving out the one on its way now (its row is the request's). */
  waitingStates: ReadonlyMap<string, OutboxState>;
  /** Notes waiting to be sent: not the ones the server refused, nor one waiting on its delete's Undo. */
  queuedCount: number;
  /** False once the phone says it has no network. */
  isOnline: boolean;
  /** Notes wait but none will go for a while: stopped until signed in again, or every one waiting out a backoff. */
  isWaitingToSync: boolean;
  /** The phone's store of notes wouldn't open, so what it holds can't be read: `entries` says nothing. */
  isStoreUnavailable: boolean;
  /** At the cap: Save would be refused. */
  isFull: boolean;
  /**
   * Puts a note on the phone, before anything is sent, and answers as soon as it's stored. Rejects only when it
   * wasn't stored (the phone's storage couldn't be opened or written), so the caller may send it another way.
   */
  enqueue: (text: string, clientId: string, capturedAt: string) => Promise<EnqueueResult>;
  /** Sends a refused note again, from the start of its backoff. */
  retry: (clientId: string) => Promise<void>;
  /** Keeps a note from being sent while its delete waits on Undo. */
  hold: (clientId: string) => void;
  /** Undo: it can go again. */
  release: (clientId: string) => void;
  /** Deletes a note from the phone. If it reached the server first, the server's id, for deleting it there. */
  discard: (clientId: string) => Promise<string | null>;
  /**
   * Drops every note an account has waiting: on signing out, or deleting the account. The signed-in account's,
   * unless given an email: a session that has already ended no longer says whose they were.
   */
  clearAccount: (accountEmail?: string) => Promise<void>;
  /** Told of each note as it reaches the server, with the server's copy. */
  subscribeSent: (listener: (saved: Entry) => void) => () => void;
}
