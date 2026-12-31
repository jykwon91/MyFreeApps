/** What putting a visit in the outbox came to: stored, or refused because the phone already holds as many as it will. */
export type EnqueueResult = "queued" | "full";
