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
  company_name: string;
  application_id: string | null;
  name: string | null;
  title: string | null;
  email: string | null;
  linkedin_url: string | null;
  role: string | null;
  notes: string | null;
  connection_note: string | null;
  follow_up_message: string | null;
  /** A `PersonStatus`; a string so one added on the backend later still arrives. */
  status: string;
  status_changed_at: string | null;
  /** A calendar day, "YYYY-MM-DD", in the user's own timezone. */
  next_follow_up_on: string | null;
  /** That day has arrived and outreach isn't closed, as the server reckons the user's today. */
  follow_up_due: boolean;
  /** In the user's imported LinkedIn connections. */
  is_first_degree: boolean;
  created_at: string;
  updated_at: string;
}
