import type { OutboxRow } from "./outbox-row";
import type { SendOutcome } from "./send-outcome";

/** Sends one kind of row. It maps what the server said to an outcome (failureOutcome does it for HTTP) and never logs the payload. */
export type OutboxSender<S> = (row: OutboxRow) => Promise<SendOutcome<S>>;
