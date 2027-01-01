/** An outbox row's status: waiting its turn (or a retry), or refused by the server and kept for the owner to decide. */
export type OutboxStatus = "queued" | "failed";
