import type { OutboxEntry } from "./outbox-entry";

/** A note going into the outbox: the store gives it its place in line. */
export type NewOutboxEntry = Omit<OutboxEntry, "seq">;
