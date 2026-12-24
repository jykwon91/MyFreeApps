import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import type { PeopleState } from "@myjobhunter/api-client/types/people-state";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { RootState } from "./store";

/**
 * The person as the cached list behind the screen that opened their sheet holds them now (that company's list, or the
 * full People list when no company is given), else as given. A screen's own copy can be behind the cache while its
 * list reloads (the hook keeps showing the last result until the reload ends), and the cache is where a draft that
 * just landed is already written. Another list, cached earlier, may be older, so it is never the one read.
 */
export function cachedPerson(state: RootState, person: Person, companyId: string | undefined): Person {
  const peopleState = state as PeopleState;
  const list =
    companyId === undefined ? peopleApi.endpoints.listPeople.select()(peopleState).data : peopleApi.endpoints.listCompanyPeople.select(companyId)(peopleState).data;
  return list?.items.find((candidate) => candidate.id === person.id) ?? person;
}
