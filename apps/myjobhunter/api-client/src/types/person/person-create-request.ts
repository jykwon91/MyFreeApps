import type { PersonRole } from "./person-role";

/** Body for POST /people. The backend needs a name, an email or a LinkedIn profile link. */
export interface PersonCreateRequest {
  company_id: string;
  application_id?: string;
  name?: string;
  title?: string;
  email?: string;
  linkedin_url?: string;
  role?: PersonRole;
  notes?: string;
}
