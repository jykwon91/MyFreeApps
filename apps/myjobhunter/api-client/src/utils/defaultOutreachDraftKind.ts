import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";

/** Once they're connected, the next thing to write is a follow-up. */
export function defaultOutreachDraftKind(status: string): OutreachDraftKind {
  return ["connected", "messaged", "replied"].includes(status) ? "follow_up" : "connection_note";
}
