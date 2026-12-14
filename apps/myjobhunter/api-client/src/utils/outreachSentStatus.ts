import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";
import type { PersonStatus } from "../types/person/person-status";

/**
 * The status to offer once a message has been copied, or null when the person is already past it,
 * so a second copy never moves them backwards or reopens a closed one.
 */
export function outreachSentStatus(kind: OutreachDraftKind, current: string): PersonStatus | null {
  if (kind === "connection_note") return current === "to_contact" ? "requested" : null;
  return ["to_contact", "requested", "connected"].includes(current) ? "messaged" : null;
}
