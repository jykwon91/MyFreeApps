import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import { optimisticEntry } from "@myquicklist/api-client/utils/entryChanges";

/** A note still on the phone as a row of "Just captured": the note as the server will return it, under its unsaved id. */
export function outboxRowEntry(entry: OutboxEntry, unsortedListId: string): Entry {
  return optimisticEntry({ text: entry.text, client_id: entry.client_id, captured_at: entry.captured_at }, unsortedListId);
}
