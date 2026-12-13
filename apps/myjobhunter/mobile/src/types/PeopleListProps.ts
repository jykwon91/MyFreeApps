import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PeopleListProps {
  /** The sub-heading on an application's split list. */
  title?: string;
  people: readonly Person[];
  emptyText: string;
  onEdit: (person: Person) => void;
}
