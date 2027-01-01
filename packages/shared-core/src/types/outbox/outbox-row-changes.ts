import type { OutboxRow } from "./outbox-row";

/** What sending changes on a waiting row: the only fields the outbox ever updates. */
export type OutboxRowChanges = Partial<Pick<OutboxRow, "attempts" | "next_attempt_at" | "status">>;
