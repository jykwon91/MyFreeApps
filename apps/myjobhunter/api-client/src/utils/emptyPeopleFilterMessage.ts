import { FOLLOW_UP_MESSAGES } from "../constants/followUpMessages";
import { PERSON_STATUS_LABELS } from "../constants/personStatusLabels";
import type { PeopleFilter } from "../types/person/people-filter";

export function emptyPeopleFilterMessage(filter: PeopleFilter): string {
  return filter === "due" ? FOLLOW_UP_MESSAGES.nothingDue : FOLLOW_UP_MESSAGES.noneAtStatus(PERSON_STATUS_LABELS[filter]);
}
