import { FOLLOW_UP_MESSAGES } from "../constants/followUpMessages";
import { PERSON_STATUS_LABELS } from "../constants/personStatusLabels";
import { PERSON_STATUS_ORDER } from "../constants/personStatusOrder";
import type { PeopleFilter } from "../types/person/people-filter";
import type { PeopleFilterOption } from "../types/person/people-filter-option";
import type { Person } from "../types/person/person";
import { filterPeople } from "./filterPeople";

/** Due, then each status, each with how many people it shows. */
export function peopleFilterOptions(people: readonly Person[]): PeopleFilterOption[] {
  const filters: PeopleFilter[] = ["due", ...PERSON_STATUS_ORDER];
  return filters.map((value) => {
    const name = value === "due" ? FOLLOW_UP_MESSAGES.dueFilter : PERSON_STATUS_LABELS[value];
    return { value, label: FOLLOW_UP_MESSAGES.filterLabel(name, filterPeople(people, value).length) };
  });
}
