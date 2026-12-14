import { PERSON_STATUS_LABELS } from "../constants/personStatusLabels";
import { humanizeKey } from "./humanizeKey";
import { isPersonStatus } from "./isPersonStatus";

export function formatPersonStatus(status: string): string {
  return isPersonStatus(status) ? PERSON_STATUS_LABELS[status] : humanizeKey(status);
}
