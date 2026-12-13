import type { Person } from "@myjobhunter/api-client/types/person/person";

export interface PeopleListProps {
  people: readonly Person[];
  emptyText: string;
  onEdit: (person: Person) => void;
  /** Asks before removing; the section owns the confirm. */
  onRemove: (person: Person) => void;
  /** The person whose removal is on its way. */
  removingId: string | null;
}
