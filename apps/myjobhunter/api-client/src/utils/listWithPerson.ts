import type { Person } from "../types/person/person";
import type { PersonListResponse } from "../types/person/person-list-response";

/** A list with one person replaced by what the server just saved, in the same place. Unchanged when they aren't in it. */
export function listWithPerson(list: PersonListResponse, saved: Person): PersonListResponse {
  return { ...list, items: list.items.map((person) => (person.id === saved.id ? saved : person)) };
}
