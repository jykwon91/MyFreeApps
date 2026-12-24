/**
 * How putting a status back ended: done, or why not (failure is null when a cache reset called it off, so there is nothing to
 * say), and whether the person turned out to be gone (a 404).
 */
export type UndoResult = { undone: true } | { undone: false; failure: string | null; gone: boolean };
