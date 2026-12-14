import { PERSON_STATUS_ORDER } from "../constants/personStatusOrder";
import type { PeopleFilter } from "../types/person/people-filter";
import type { Person } from "../types/person/person";

/** Due when anyone is; otherwise the first status that has someone, so the page doesn't open empty. */
export function defaultPeopleFilter(people: readonly Person[]): PeopleFilter {
  if (people.some((person) => person.follow_up_due)) return "due";
  return PERSON_STATUS_ORDER.find((status) => people.some((person) => person.status === status)) ?? "to_contact";
}
