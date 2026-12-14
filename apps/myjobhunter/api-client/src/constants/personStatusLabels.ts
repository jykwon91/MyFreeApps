import type { PersonStatus } from "../types/person/person-status";

/** Display label per outreach status. */
export const PERSON_STATUS_LABELS: Record<PersonStatus, string> = {
  to_contact: "To contact",
  requested: "Requested",
  connected: "Connected",
  messaged: "Messaged",
  replied: "Replied",
  closed: "Closed",
};
