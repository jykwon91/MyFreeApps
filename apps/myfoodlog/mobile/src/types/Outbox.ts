import type { EnqueueResult } from "@myfoodlog/api-client/types/outbox/enqueue-result";
import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";

/** The phone's outbox, for every signed-in screen (useOutbox). */
export interface Outbox {
  /** The signed-in account's rows still on the phone (places, visits, dishes and photos), oldest first. */
  rows: readonly OutboxRow[];
  /** The client_id of the row on its way now, or null. */
  sendingId: string | null;
  /** False once the phone says it has no network. */
  isOnline: boolean;
  /** Rows wait but none will go for a while: stopped until signed in again, or every one waiting out a backoff. */
  isWaitingToSync: boolean;
  /** The phone's store wouldn't open, so what it holds can't be read: `rows` says nothing. */
  isStoreUnavailable: boolean;
  /** At the cap: another visit would be refused. */
  isFull: boolean;
  /**
   * Puts a visit with its place, dishes and photos on the phone, before anything is sent, and answers as soon as it's
   * all stored. Rejects only when it wasn't stored (the phone's storage couldn't be opened or written), and then
   * nothing of the visit is left behind.
   */
  enqueueVisit: (submission: VisitSubmission) => Promise<EnqueueResult>;
  /** Sends the refused rows among these again, from the start of their backoff. */
  retry: (clientIds: readonly string[]) => Promise<void>;
  /** Deletes these rows from the phone (a visit's place, dishes and photos go with it), with their files. */
  discard: (clientIds: readonly string[]) => Promise<void>;
  /**
   * Drops every row an account has waiting, with their files: on signing out, or deleting the account. The
   * signed-in account's, unless given an email: a session that has already ended no longer says whose they were.
   */
  clearAccount: (accountEmail?: string) => Promise<void>;
}
