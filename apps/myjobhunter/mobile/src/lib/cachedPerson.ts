import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { RootState } from "./store";

/**
 * The person as the cached people list holds them now, else as given. A screen's own copy can be behind the cache while the
 * list reloads (the hook keeps showing the last result until the reload ends), and the cache is where a draft that
 * just landed is already written.
 */
export function cachedPerson(state: RootState, person: Person): Person {
  // The app's state type comes from the shared base api, which doesn't know this app's "People" tag type that the selector asks for.
  return peopleApi.endpoints.listPeople.select()(state as never).data?.items.find((candidate) => candidate.id === person.id) ?? person;
}
