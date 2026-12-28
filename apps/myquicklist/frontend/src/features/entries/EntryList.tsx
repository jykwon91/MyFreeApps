import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntryRow from "./EntryRow";

interface EntryListProps {
  entries: readonly Entry[];
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  /** client_ids of notes still sorting after the polling window. */
  stalledIds: ReadonlySet<string>;
  label: string;
  removesOnMove: boolean;
  onDeleteRequest: (entry: Entry) => void;
}

/** Rows keyed by client_id, which a just-saved note keeps when the server's id replaces its temporary one. */
export default function EntryList({
  entries,
  lists,
  listsById,
  stalledIds,
  label,
  removesOnMove,
  onDeleteRequest,
}: EntryListProps) {
  return (
    <ul aria-label={label}>
      {entries.map((entry) => (
        <EntryRow
          key={entry.client_id}
          entry={entry}
          lists={lists}
          listsById={listsById}
          stalled={stalledIds.has(entry.client_id)}
          removesOnMove={removesOnMove}
          onDeleteRequest={onDeleteRequest}
        />
      ))}
    </ul>
  );
}
