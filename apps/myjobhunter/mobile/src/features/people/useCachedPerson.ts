import type { Person } from "@myjobhunter/api-client/types/person/person";
import { useSelector } from "react-redux";
import { cachedPerson } from "../../lib/cachedPerson";
import type { RootState } from "../../lib/store";

/** The person as the screen's cached list has them now: the sheet's own copy is as they were when it opened. */
export function useCachedPerson(person: Person, companyId: string | undefined): Person {
  return useSelector((state: RootState) => cachedPerson(state, person, companyId));
}
