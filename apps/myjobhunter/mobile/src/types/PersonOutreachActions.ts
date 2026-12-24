import type { Person } from "@myjobhunter/api-client/types/person/person";

/** What a person's outreach controls ask of the screen they sit on, which owns the sheets and the save. */
export interface PersonOutreachActions {
  /** Whether this person's status is being saved now, or an Undo of it. */
  isSaving: (personId: string) => boolean;
  chooseStatus: (person: Person) => void;
  chooseDate: (person: Person) => void;
  chooseDraft: (person: Person) => void;
}
