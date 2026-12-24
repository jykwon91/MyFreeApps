import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";
import type { Person } from "../types/person/person";

/** Both of a person's saved messages, empty where there is none. */
export function outreachDraftTexts(person: Pick<Person, "connection_note" | "follow_up_message">): Record<OutreachDraftKind, string> {
  return { connection_note: person.connection_note ?? "", follow_up: person.follow_up_message ?? "" };
}
