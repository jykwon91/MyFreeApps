import type { OutboxSender } from "@platform/core/types/outbox/outbox-sender";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";

/** What differs from app to app in the phone's offline outbox; the engine (useOutboxEngine) does the rest. */
export interface OutboxEngineOptions<S> {
  /** Where rows wait. Opened once; the first one given is kept for the life of the hook. */
  openStore: () => Promise<OutboxStore>;
  /** One sender per row kind this build sends. */
  senders: Readonly<Record<string, OutboxSender<S>>>;
  /** Who is signed in, as the outbox keys rows, or null. */
  accountId: () => string | null;
  /** Calls the listener when the session changes (a sign-in or sign-out); returns the way to stop. */
  subscribeSession: (listener: () => void) => () => void;
  /** Only rows this build sends: one of a kind it doesn't know (from a newer build) is neither shown nor counted. */
  keepRow: (row: OutboxRow) => boolean;
  /** The rows that will go on their own, for "waiting to sync": not refused, not held. */
  sendable: (rows: readonly OutboxRow[]) => readonly OutboxRow[];
  /** A row waiting on its delete's Undo: not sent while it waits. */
  isHeld: (clientId: string) => boolean;
  /** A row reached the server: the row, and what its sender answered. */
  onSent: (row: OutboxRow, result: S) => void;
  /** Once, each time the store opens (after the drainer is attached): for housekeeping such as sweeping files. Failures are reported, never thrown. */
  onStoreOpened?: (store: OutboxStore) => Promise<void>;
  /** Before each drain: takes in rows that arrive some other way (notes shared to the phone). Failures are reported, never thrown. */
  beforeDrain?: (store: OutboxStore) => Promise<void>;
  /** A wait longer than this counts as "not syncing". */
  syncingWaitMs: number;
  /** What the rows are, for the errors it reports ("notes", "visits"). */
  noun: string;
}
