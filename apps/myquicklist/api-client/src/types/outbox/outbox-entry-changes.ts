import type { OutboxEntry } from "./outbox-entry";

/** What sending changes on a waiting note: the only fields the outbox ever updates. */
export type OutboxEntryChanges = Partial<Pick<OutboxEntry, "attempts" | "next_at" | "state">>;
