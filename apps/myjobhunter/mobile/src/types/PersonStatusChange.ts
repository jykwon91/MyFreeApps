import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import type { PersonOutreachActions } from "./PersonOutreachActions";
import type { StatusChangeResult } from "./StatusChangeResult";

/** What a screen needs to save a status: who is being saved now, and the change itself. */
export interface PersonStatusChange {
  isSaving: PersonOutreachActions["isSaving"];
  /** Saves the status and toasts who it was for, with Undo. A failure is toasted too, unless `reportFailure` is false and the caller shows it. */
  change: (person: Person, status: PersonStatus, reportFailure?: boolean) => Promise<StatusChangeResult>;
}
