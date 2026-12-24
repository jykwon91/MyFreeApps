import type { Person } from "../types/person/person";
import type { PersonListResponse } from "../types/person/person-list-response";
import type { PersonUpdateRequest } from "../types/person/person-update-request";

/** A list with one person's fields changed in the same place; the very same list when they aren't in it, so nothing re-renders. */
export function listWithPersonPatch(list: PersonListResponse, id: string, patch: PersonUpdateRequest): PersonListResponse {
  if (!list.items.some((person) => person.id === id)) return list;
  return { ...list, items: list.items.map((person: Person) => (person.id === id ? { ...person, ...patch } : person)) };
}
