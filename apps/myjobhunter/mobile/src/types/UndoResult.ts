/** How putting a status back ended: done, or why not (null when a cache reset called it off, so there is nothing to say). */
export type UndoResult = { undone: true } | { undone: false; failure: string | null };
