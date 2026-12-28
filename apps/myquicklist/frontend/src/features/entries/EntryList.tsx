import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntryRow from "./EntryRow";

interface EntryListProps {
  entries: readonly Entry[];
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  stalledIds: ReadonlySet<string>;
  label: string;
}

export default function EntryList({ entries, lists, listsById, stalledIds, label }: EntryListProps) {
  return (
    <ul aria-label={label}>
      {entries.map((entry) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          lists={lists}
          listsById={listsById}
          stalled={stalledIds.has(entry.id)}
        />
      ))}
    </ul>
  );
}
