import type { PersonStatus } from "../types/person/person-status";
import type { StatusTone } from "../types/status-tone";

/** The status pill's colour. The label always says the status too. */
export const PERSON_STATUS_TONES: Record<PersonStatus, StatusTone> = {
  to_contact: "neutral",
  requested: "warning",
  connected: "info",
  messaged: "warning",
  replied: "success",
  closed: "neutral",
};
