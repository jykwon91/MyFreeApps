import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PersonListItemProps {
  person: Person;
  onEdit: (person: Person) => void;
  onRemove: (person: Person) => void;
  isRemoving: boolean;
}
