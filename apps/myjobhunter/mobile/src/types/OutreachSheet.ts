import type { Person } from "@myjobhunter/api-client/types/person/person";

/** Which sheet is open, and for whom as they were when it opened: the card may leave the list while it is up. */
export interface OutreachSheet {
  kind: "status" | "date" | "draft";
  person: Person;
}
