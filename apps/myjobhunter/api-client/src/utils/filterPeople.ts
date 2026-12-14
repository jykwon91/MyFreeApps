import type { PeopleFilter } from "../types/person/people-filter";
import type { Person } from "../types/person/person";

/** Earliest follow-up day first, people with none last; otherwise the order they came in. */
function byFollowUpDay(a: Person, b: Person): number {
  if (a.next_follow_up_on === b.next_follow_up_on) return 0;
  if (a.next_follow_up_on === null) return 1;
  if (b.next_follow_up_on === null) return -1;
  return a.next_follow_up_on < b.next_follow_up_on ? -1 : 1;
}

/** The people one filter shows. Whether a follow-up is due is the server's call, by the user's own day. */
export function filterPeople(people: readonly Person[], filter: PeopleFilter): Person[] {
  const matches = (person: Person) => (filter === "due" ? person.follow_up_due : person.status === filter);
  return people.filter(matches).sort(byFollowUpDay);
}
