import type { Person } from "./person";

/** What `POST /people/{id}/draft` returns. The text is already saved on the person. */
export interface OutreachDraft {
  text: string;
  length: number;
  /** A cap for a connection note; the length aimed for in a follow-up. */
  limit: number;
  /** The person as saved with the draft: every field, and the version the next change to them is decided on. */
  person: Person;
}
