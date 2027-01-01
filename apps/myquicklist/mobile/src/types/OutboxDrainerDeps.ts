import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { OutboxStore } from "@myquicklist/api-client/types/outbox/outbox-store";
import type { SendOutcome } from "@myquicklist/api-client/types/outbox/send-outcome";
import type { Mutex } from "./Mutex";

/** What the drainer works with: the store, one send, and the world (who's signed in, the network, the clock). */
export interface OutboxDrainerDeps {
  store: OutboxStore;
  send: (entry: OutboxEntry) => Promise<SendOutcome>;
  /** The lock every change to the store takes, so a delete or a sign-out never lands in the middle of a send. */
  exclusive: Mutex;
  /** Who is signed in now, or null: only their notes are sent. */
  accountId: () => string | null;
  /** False only when the phone knows it has no network. */
  isOnline: () => boolean;
  /** A note waiting on its delete's Undo: not sent while it waits. */
  isHeld: (clientId: string) => boolean;
  now: () => number;
  /** In [0, 1), for the backoff's jitter. */
  random: () => number;
  /** The store or the drainer's state changed: read them again. */
  onChange: () => void;
  /** The store failed under a send (read or write): reported by kind, and the drainer tries again shortly. */
  onStoreError: (error: unknown) => void;
  /** A note reached the server: the server's copy of it. */
  onSent: (saved: Entry) => void;
}
