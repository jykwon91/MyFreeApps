import { PERSON_MESSAGES } from "../constants/personMessages";
import type { Person } from "../types/person/person";

/** The name to show for a person, falling back to their email. */
export function personDisplayName(person: Pick<Person, "name" | "email">): string {
  return person.name ?? person.email ?? PERSON_MESSAGES.unnamed;
}
