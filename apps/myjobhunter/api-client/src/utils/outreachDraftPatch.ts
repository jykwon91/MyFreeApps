import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";
import type { PersonUpdateRequest } from "../types/person/person-update-request";

/** The update that saves an edited message on the person: each kind has a field of its own. */
export function outreachDraftPatch(kind: OutreachDraftKind, text: string): PersonUpdateRequest {
  return kind === "connection_note" ? { connection_note: text } : { follow_up_message: text };
}
