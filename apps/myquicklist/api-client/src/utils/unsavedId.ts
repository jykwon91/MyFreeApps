import { UNSAVED_ID_PREFIX } from "../constants/unsavedEntry";

/** The id a note shows under until the server has it. */
export function unsavedIdOf(clientId: string): string {
  return `${UNSAVED_ID_PREFIX}${clientId}`;
}

/** The client_id behind an unsaved note's id, or null for a note the server has. */
export function clientIdOfUnsaved(entryId: string): string | null {
  return entryId.startsWith(UNSAVED_ID_PREFIX) ? entryId.slice(UNSAVED_ID_PREFIX.length) : null;
}
