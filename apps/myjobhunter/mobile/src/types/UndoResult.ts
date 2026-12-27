import type { Person } from "@myjobhunter/api-client/types/person/person";

/**
 * How putting a status back ended: done (`person` as the server saved them), or why not (failure is null when a cache reset called it off, so there is nothing to
 * say), whether the person turned out to be gone (a 404), and the person as they are now when it was refused because they
 * had changed elsewhere (else null).
 */
export type UndoResult = { undone: true; person: Person } | { undone: false; failure: string | null; gone: boolean; current: Person | null };
