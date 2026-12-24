import { CONNECTION_NOTE_MAX_LENGTH, FOLLOW_UP_TARGET_LENGTH } from "../constants/outreachDraftLimits";
import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";

/** How long a message of this kind may be (a note) or aims to be (a follow-up). */
export function outreachDraftLimit(kind: OutreachDraftKind): number {
  return kind === "connection_note" ? CONNECTION_NOTE_MAX_LENGTH : FOLLOW_UP_TARGET_LENGTH;
}
