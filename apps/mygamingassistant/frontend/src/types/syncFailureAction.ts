/** What a failed sync's notice offers: start it again, fix the source's scope, or nothing. */
export type SyncFailureAction = "retry" | "edit_scope" | "none";
