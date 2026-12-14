import type { Person } from "../types/person/person";

/** A closed person has nothing to follow up, unless a day was set on them on purpose. */
export function showsFollowUp(person: Pick<Person, "status" | "next_follow_up_on">): boolean {
  return person.status !== "closed" || person.next_follow_up_on !== null;
}
