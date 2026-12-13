import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PersonCardProps {
  person: Person;
  onEdit: (person: Person) => void;
}
