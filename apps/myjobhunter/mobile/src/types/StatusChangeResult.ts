import type { UndoResult } from "./UndoResult";

/**
 * How a status save ended: saved, with a way to put it back that a caller showing its own result can use (null when the old
 * status is unknown), or why not (null when a cache reset called it off, so there is nothing to say).
 */
export type StatusChangeResult = { saved: true; undo: (() => Promise<UndoResult>) | null } | { saved: false; failure: string | null };
