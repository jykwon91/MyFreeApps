import type { PersonRole } from "./person-role";
import type { PersonStatus } from "./person-status";

/**
 * The fields PATCH /people/{id} changes: only the fields sent change, and `null` clears one. `updatePerson` adds
 * `expected_updated_at` (see PersonUpdateArgs).
 */
export interface PersonUpdateRequest {
  name?: string | null;
  title?: string | null;
  email?: string | null;
  linkedin_url?: string | null;
  role?: PersonRole | null;
  notes?: string | null;
  /** A new status sets the follow-up day too, unless `next_follow_up_on` is sent with it. */
  status?: PersonStatus;
  next_follow_up_on?: string | null;
  connection_note?: string | null;
  follow_up_message?: string | null;
}
