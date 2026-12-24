import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import type { PersonOutreachActions } from "./PersonOutreachActions";

/** What a screen needs to save a status: who is being saved now, and the change itself. */
export interface PersonStatusChange {
  isSaving: PersonOutreachActions["isSaving"];
  change: (person: Person, status: PersonStatus) => Promise<void>;
}
