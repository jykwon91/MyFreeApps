import type { OutboxRow } from "./outbox-row";

/** A row going into the outbox: the store gives it its id and the time it went in. */
export type NewOutboxRow<P = unknown> = Omit<OutboxRow<P>, "id" | "created_at">;
