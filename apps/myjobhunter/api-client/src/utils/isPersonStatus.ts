import { PERSON_STATUS_LABELS } from "../constants/personStatusLabels";
import type { PersonStatus } from "../types/person/person-status";

/** True for a status this client knows; the backend may add one later. */
export function isPersonStatus(value: string): value is PersonStatus {
  return Object.prototype.hasOwnProperty.call(PERSON_STATUS_LABELS, value);
}
