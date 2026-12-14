import type { PersonRole } from "./person-role";

/** Body for PATCH /people/{id}: only the fields sent change, and `null` clears one. */
export interface PersonUpdateRequest {
  name?: string | null;
  title?: string | null;
  email?: string | null;
  linkedin_url?: string | null;
  role?: PersonRole | null;
  notes?: string | null;
}
