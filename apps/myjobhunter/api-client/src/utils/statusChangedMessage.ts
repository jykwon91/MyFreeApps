import { FOLLOW_UP_MESSAGES } from "../constants/followUpMessages";
import type { Person } from "../types/person/person";
import { formatCalendarDate } from "./formatCalendarDate";
import { formatPersonStatus } from "./formatPersonStatus";

/** What to say once a status is saved, including the follow-up day the server picked or kept. */
export function statusChangedMessage(person: Pick<Person, "status" | "next_follow_up_on">): string {
  const status = formatPersonStatus(person.status);
  if (person.next_follow_up_on === null) return FOLLOW_UP_MESSAGES.statusSaved(status);
  return FOLLOW_UP_MESSAGES.statusSavedWithDay(status, formatCalendarDate(person.next_follow_up_on));
}
