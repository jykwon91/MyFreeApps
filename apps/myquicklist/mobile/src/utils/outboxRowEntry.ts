import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { optimisticEntry } from "@myquicklist/api-client/utils/entryChanges";
import { entryPayloadOf } from "@myquicklist/api-client/utils/entryOutbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";

/** A note still on the phone as a row of "Just captured": the note as the server will return it, under its unsaved id. Null for a row that isn't a note. */
export function outboxRowEntry(row: OutboxRow, unsortedListId: string): Entry | null {
  const payload = entryPayloadOf(row);
  if (payload === null) return null;
  return optimisticEntry({ text: payload.text, client_id: row.client_id, captured_at: row.captured_at }, unsortedListId);
}
