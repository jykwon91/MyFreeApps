import type { Person } from "../types/person/person";
import type { PersonFormValues } from "../types/person/person-form-values";
import { isPersonRole } from "./isPersonRole";

/** A saved person as the edit form starts. A role this client doesn't know shows as not set, and is kept. */
export function personFormValues(person: Person): PersonFormValues {
  return {
    name: person.name ?? "",
    title: person.title ?? "",
    email: person.email ?? "",
    linkedin_url: person.linkedin_url ?? "",
    role: person.role !== null && isPersonRole(person.role) ? person.role : "",
    notes: person.notes ?? "",
  };
}
