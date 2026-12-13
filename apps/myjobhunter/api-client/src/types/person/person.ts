/**
 * A saved person at a company, as `/people` returns them.
 * Mirrors `PersonResponse` in apps/myjobhunter/backend/app/schemas/people/person_response.py.
 *
 * `role` is a plain string: a role added on the backend after this client
 * was built still arrives, and `formatPersonRole` reads it sensibly.
 */
export interface Person {
  id: string;
  user_id: string;
  company_id: string;
  application_id: string | null;
  name: string | null;
  title: string | null;
  email: string | null;
  linkedin_url: string | null;
  role: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
