import type { Person } from "@myjobhunter/api-client/types/person/person";

/** A saved person, with whatever a test cares about changed. */
export function personRecord(overrides: Partial<Person> & Pick<Person, "id" | "company_id">): Person {
  return {
    user_id: "u1",
    application_id: null,
    name: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
    company_name: "Acme",
    status: "to_contact",
    status_changed_at: null,
    next_follow_up_on: null,
    follow_up_due: false,
    is_first_degree: false,
    created_at: "2026-10-21T00:00:00Z",
    updated_at: "2026-10-21T00:00:00Z",
    ...overrides,
  };
}
