import { PERSON_STATUS_TONES } from "../constants/personStatusTones";
import type { StatusTone } from "../types/status-tone";
import { isPersonStatus } from "./isPersonStatus";

export function personStatusTone(status: string): StatusTone {
  return isPersonStatus(status) ? PERSON_STATUS_TONES[status] : "neutral";
}
