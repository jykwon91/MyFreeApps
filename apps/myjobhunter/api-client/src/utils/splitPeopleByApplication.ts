import type { PeopleByApplication } from "../types/person/people-by-application";
import type { Person } from "../types/person/person";

/** A company's people, split into this application's and everyone else there. */
export function splitPeopleByApplication(people: readonly Person[], applicationId: string): PeopleByApplication {
  return {
    forApplication: people.filter((person) => person.application_id === applicationId),
    others: people.filter((person) => person.application_id !== applicationId),
  };
}
