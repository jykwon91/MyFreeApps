import type { UndoHandle } from "./UndoHandle";

/**
 * How a status save ended: saved, with a way to put it back that a caller showing its own result can use (null when the old
 * status is unknown), or why not (failure is null when a cache reset called it off, so there is nothing to say), and whether
 * the person turned out to be gone (a 404).
 */
export type StatusChangeResult = { saved: true; undo: UndoHandle | null } | { saved: false; failure: string | null; gone: boolean };
