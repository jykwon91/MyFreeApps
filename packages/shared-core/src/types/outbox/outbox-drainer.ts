import type { DrainOptions } from "./drain-options";

/** The one sender of the phone's outbox (createOutboxDrainer). */
export interface OutboxDrainer {
  /** Sends what is due, oldest first, one at a time; a call while it runs joins that run. */
  drain: (options?: DrainOptions) => Promise<void>;
  /** After a 401 it waits for the next sign-in; this lets it go again. */
  resume: () => void;
  isPaused: () => boolean;
  isDraining: () => boolean;
  /** The client_id of the row on its way now, or null. */
  sendingId: () => string | null;
  /** Stops for good: no more sends or wake-ups (the provider is gone). */
  stop: () => void;
}
