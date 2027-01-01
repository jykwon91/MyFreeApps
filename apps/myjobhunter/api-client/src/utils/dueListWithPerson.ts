import type { Person } from "../types/person/person";
import type { PersonListResponse } from "../types/person/person-list-response";
import { listWithPerson } from "./listWithPerson";
import { withoutListItem } from "./withoutListItem";

/** The due list once one person is saved: still there, as saved, when they are due; gone when not. */
export function dueListWithPerson(list: PersonListResponse, saved: Person): PersonListResponse {
  return saved.follow_up_due ? listWithPerson(list, saved) : withoutListItem(list, saved.id);
}
