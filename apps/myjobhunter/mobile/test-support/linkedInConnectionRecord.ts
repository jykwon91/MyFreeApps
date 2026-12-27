import type { LinkedInConnection } from "@myjobhunter/api-client/types/linkedin-connection/linkedin-connection";

/** An imported LinkedIn connection, with whatever a test cares about changed. */
export function linkedInConnectionRecord(overrides: Partial<LinkedInConnection> & Pick<LinkedInConnection, "id">): LinkedInConnection {
  return {
    first_name: "Test",
    last_name: "Person 1",
    profile_url: null,
    company: "Test Company 1",
    position: "Engineer",
    connected_on: null,
    person_id: null,
    ...overrides,
  };
}
