/** An outbox note's state: waiting its turn (or a retry), or refused by the server and kept for the owner to decide. */
export type OutboxState = "queued" | "failed";
