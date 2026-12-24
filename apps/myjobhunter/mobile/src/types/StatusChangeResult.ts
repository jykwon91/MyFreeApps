/** How a status save ended: saved, or why not (null when a cache reset called it off, so there is nothing to say). */
export type StatusChangeResult = { saved: true } | { saved: false; failure: string | null };
