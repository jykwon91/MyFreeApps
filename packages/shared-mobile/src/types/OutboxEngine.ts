import type { Mutex } from "@platform/core/types/outbox/mutex";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";

/** The shared half of an app's outbox: what a screen reads and what the app's own save, retry and delete build on. */
export interface OutboxEngine {
  /** The signed-in account's kept rows, oldest first. */
  rows: readonly OutboxRow[];
  /** The client_id of the row on its way now, or null. */
  sendingId: string | null;
  isOnline: boolean;
  /** Rows wait but none will go for a while: stopped until signed in again, or every one waiting out a backoff. */
  isWaitingToSync: boolean;
  /** The store wouldn't open, so `rows` says nothing. */
  isStoreUnavailable: boolean;
  /** The open store; opens it on first use, and rejects while a failed open is backing off. */
  ready: () => Promise<OutboxStore>;
  /** Sends, deletes and sign-out's clear take turns on this. */
  exclusive: Mutex;
  /** Saves take turns among themselves only, for the cap: a save never waits for a send. */
  saveLock: Mutex;
  /** Sends what is due. */
  drain: () => void;
  /** Reads the rows again (a failed read is reported and retried). */
  refresh: () => void;
  /** Lets the sender go again after a 401 stopped it. */
  resume: () => void;
}
