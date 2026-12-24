import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PersonContactLinksProps {
  person: Pick<Person, "linkedin_url" | "email">;
}
