import { textLength } from "@platform/core/utils/textLength";
import { CONNECTION_NOTE_MAX_LENGTH } from "../constants/outreachDraftLimits";
import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";

/** Only a connection note has a cap; a follow-up's length is an aim, so it is never too long here. */
export function isOutreachDraftTooLong(kind: OutreachDraftKind, text: string): boolean {
  return kind === "connection_note" && textLength(text) > CONNECTION_NOTE_MAX_LENGTH;
}
