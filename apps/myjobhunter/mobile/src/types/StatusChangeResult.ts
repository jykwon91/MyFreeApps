import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { UndoHandle } from "./UndoHandle";

/**
 * How a status save ended: saved (`person` as the server saved them, whose version the next change is decided on), with a way to put it back that a caller showing its own result can use (null when the old
 * status is unknown), or why not (failure is null when a cache reset called it off, so there is nothing to say), and whether
 * the person turned out to be gone (a 404). `current` is the person as they are now when the save was refused because they
 * had changed elsewhere, else null.
 */
export type StatusChangeResult = { saved: true; person: Person; undo: UndoHandle | null } | { saved: false; failure: string | null; gone: boolean; current: Person | null };
