import type { PeopleListProps } from "@/types/people/people-list-props";
import PersonListItem from "./PersonListItem";

export default function PeopleList({ people, emptyText, onEdit, onRemove, removingId }: PeopleListProps) {
  if (people.length === 0) {
    return <p className="text-sm text-muted-foreground border rounded-lg p-3 bg-muted/30">{emptyText}</p>;
  }
  return (
    <ul className="space-y-2">
      {people.map((person) => (
        <PersonListItem key={person.id} person={person} onEdit={onEdit} onRemove={onRemove} isRemoving={removingId === person.id} />
      ))}
    </ul>
  );
}
