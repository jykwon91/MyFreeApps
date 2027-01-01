import type { PersonUpdateRequest } from "./person-update-request";

/** What `updatePerson` takes: the fields to change, and the version of the person the change was decided on. */
export interface PersonUpdateArgs {
  id: string;
  patch: PersonUpdateRequest;
  /**
   * The `updated_at` of the person as the caller read them, exactly as the API returned it (never parsed). The server
   * refuses the change with a 409 when the person has changed since, even when it would change nothing.
   */
  expectedUpdatedAt: string;
}
