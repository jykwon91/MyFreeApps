import type { Mutex } from "./mutex";
import type { OutboxRow } from "./outbox-row";
import type { OutboxSender } from "./outbox-sender";
import type { OutboxStore } from "./outbox-store";

/** What the drainer works with: the store, a sender for each kind, and the world (who's signed in, the network, the clock). */
export interface OutboxDrainerDeps<S> {
  store: OutboxStore;
  /**
   * One sender per row kind. A row whose kind has none is left alone, neither sent nor failed: it may belong to a
   * newer build of the app.
   */
  senders: Readonly<Record<string, OutboxSender<S>>>;
  /** The lock every change to the store takes, so a delete or a sign-out never lands in the middle of a send. */
  exclusive: Mutex;
  /** Who is signed in now, or null: only their rows are sent. */
  accountId: () => string | null;
  /** False only when the phone knows it has no network. */
  isOnline: () => boolean;
  /** A row waiting on its delete's Undo: not sent while it waits. */
  isHeld: (clientId: string) => boolean;
  now: () => number;
  /** In [0, 1), for the backoff's jitter. */
  random: () => number;
  /** The store or the drainer's state changed: read them again. */
  onChange: () => void;
  /** The store failed under a send (read or write): reported by kind, and the drainer tries again shortly. */
  onStoreError: (error: unknown) => void;
  /** A row reached the server: the row, and what its sender answered. */
  onSent: (row: OutboxRow, result: S) => void;
}
